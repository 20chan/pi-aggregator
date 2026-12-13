using System.Buffers.Binary;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Aggregator.Plugins;

// Web Push (RFC 8030) with aes128gcm payload encryption (RFC 8291) and VAPID (RFC 8292), stdlib only.
public static class WebPush {
  static readonly HttpClient http = new() { Timeout = TimeSpan.FromSeconds(15) };
  static ECDsa? vapid;
  static string VAPID_SUBJECT => Environment.GetEnvironmentVariable("AGG_VAPID_SUBJECT") ?? "mailto:admin@localhost";

  public static async Task Init() {
    var der = await Kv.GetOrAdd("vapid", () => ECDsa.Create(ECCurve.NamedCurves.nistP256).ExportPkcs8PrivateKey());
    var key = ECDsa.Create();
    key.ImportPkcs8PrivateKey(der, out _);
    vapid = key;
  }

  static ECDsa Vapid => vapid ?? throw new InvalidOperationException("WebPush.Init was not called");

  /// <summary>Uncompressed P-256 point, base64url: the browser's applicationServerKey.</summary>
  public static string PublicKey => Crypto.Base64Url(UncompressedPoint(Vapid.ExportParameters(false)));

  public record Payload(string title, string body, string url, string tag);

  public static async Task SendToUser(string userId, Payload payload, ILogger logger) {
    foreach (var subscription in await PushSubscription.List(userId)) {
      try {
        var status = await Send(subscription, JsonSerializer.SerializeToUtf8Bytes(payload, JsonSerializerOptions.Web));
        if (status is HttpStatusCode.NotFound or HttpStatusCode.Gone) {
          await PushSubscription.Delete(subscription.endpoint);
        } else if ((int)status >= 400) {
          logger.LogWarning("push to {Host} failed: {Status}", new Uri(subscription.endpoint).Host, status);
        }
      } catch (Exception e) when (e is HttpRequestException or TaskCanceledException or CryptographicException or FormatException) {
        logger.LogWarning(e, "push to {Host} failed", new Uri(subscription.endpoint).Host);
      }
    }
  }

  static async Task<HttpStatusCode> Send(PushSubscription subscription, byte[] plaintext) {
    var endpoint = new Uri(subscription.endpoint);
    if (endpoint.Scheme != "https") {
      throw new HttpRequestException("push endpoints must be https");
    }
    var body = Encrypt(Crypto.FromBase64Url(subscription.p256dh), Crypto.FromBase64Url(subscription.auth), plaintext);

    using var request = new HttpRequestMessage(HttpMethod.Post, endpoint) { Content = new ByteArrayContent(body) };
    request.Content.Headers.ContentEncoding.Add("aes128gcm");
    request.Content.Headers.ContentType = new("application/octet-stream");
    request.Headers.Add("TTL", "86400");
    request.Headers.Add("Urgency", "normal");
    request.Headers.TryAddWithoutValidation("Authorization", $"vapid t={VapidJwt(endpoint)}, k={PublicKey}");
    using var response = await http.SendAsync(request);
    return response.StatusCode;
  }

  static string VapidJwt(Uri endpoint) {
    var header = Crypto.Base64Url(JsonSerializer.SerializeToUtf8Bytes(new { typ = "JWT", alg = "ES256" }));
    var claims = Crypto.Base64Url(JsonSerializer.SerializeToUtf8Bytes(new {
      aud = endpoint.GetLeftPart(UriPartial.Authority),
      exp = DateTimeOffset.UtcNow.AddHours(12).ToUnixTimeSeconds(),
      sub = VAPID_SUBJECT,
    }));
    var signature = Vapid.SignData(Encoding.ASCII.GetBytes($"{header}.{claims}"), HashAlgorithmName.SHA256, DSASignatureFormat.IeeeP1363FixedFieldConcatenation);
    return $"{header}.{claims}.{Crypto.Base64Url(signature)}";
  }

  // RFC 8291 §3.4. `serverKey` and `salt` are parameters only so the RFC test vector can be checked.
  internal static byte[] Encrypt(byte[] uaPublic, byte[] authSecret, byte[] plaintext, ECDiffieHellman? serverKey = null, byte[]? salt = null) {
    using var ownKey = serverKey == null ? ECDiffieHellman.Create(ECCurve.NamedCurves.nistP256) : null;
    var asKey = serverKey ?? ownKey!;
    salt ??= RandomNumberGenerator.GetBytes(16);

    if (uaPublic.Length != 65 || uaPublic[0] != 0x04) {
      throw new CryptographicException("p256dh must be an uncompressed P-256 point");
    }
    // ImportParameters validates that the point is on P-256 (RFC 8291 §7).
    using var ua = ECDiffieHellman.Create(new ECParameters {
      Curve = ECCurve.NamedCurves.nistP256,
      Q = new ECPoint { X = uaPublic[1..33], Y = uaPublic[33..65] },
    });
    var asPublic = UncompressedPoint(asKey.ExportParameters(false));
    var ecdhSecret = asKey.DeriveRawSecretAgreement(ua.PublicKey);

    var keyInfo = Concat(Encoding.ASCII.GetBytes("WebPush: info\0"), uaPublic, asPublic);
    var ikm = HKDF.DeriveKey(HashAlgorithmName.SHA256, ecdhSecret, 32, authSecret, keyInfo);
    var cek = HKDF.DeriveKey(HashAlgorithmName.SHA256, ikm, 16, salt, Encoding.ASCII.GetBytes("Content-Encoding: aes128gcm\0"));
    var nonce = HKDF.DeriveKey(HashAlgorithmName.SHA256, ikm, 12, salt, Encoding.ASCII.GetBytes("Content-Encoding: nonce\0"));

    var padded = Concat(plaintext, [0x02]);
    var ciphertext = new byte[padded.Length + 16];
    using (var aes = new AesGcm(cek, 16)) {
      aes.Encrypt(nonce, padded, ciphertext.AsSpan(0, padded.Length), ciphertext.AsSpan(padded.Length));
    }

    var header = new byte[16 + 4 + 1 + asPublic.Length];
    salt.CopyTo(header, 0);
    BinaryPrimitives.WriteUInt32BigEndian(header.AsSpan(16), 4096);
    header[20] = (byte)asPublic.Length;
    asPublic.CopyTo(header, 21);
    return Concat(header, ciphertext);
  }

  static byte[] UncompressedPoint(ECParameters p) => Concat([0x04], p.Q.X!, p.Q.Y!);

  static byte[] Concat(params byte[][] parts) {
    var result = new byte[parts.Sum(p => p.Length)];
    var offset = 0;
    foreach (var part in parts) {
      part.CopyTo(result, offset);
      offset += part.Length;
    }
    return result;
  }
}
