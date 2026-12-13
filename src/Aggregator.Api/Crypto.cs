using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Aggregator;

// At-rest encryption: a per-user DEK encrypts content columns and artifacts, and the master KEK wraps the DEKs.
// Blob layout: version(1) | nonce(12) | ciphertext | tag(16).
public static class Crypto {
  const byte VERSION = 1;
  const int NONCE_SIZE = 12;
  const int TAG_SIZE = 16;
  static readonly TimeSpan DEK_IDLE = TimeSpan.FromMinutes(15);

  static byte[]? kek;
  static readonly ConcurrentDictionary<string, (byte[] dek, DateTime usedAt)> deks = new();

  public static void Init(string? masterKeyBase64) {
    if (masterKeyBase64 == null) {
      throw new InvalidOperationException("AGG_MASTER_KEY is required (32 bytes, base64). Generate one with: openssl rand -base64 32");
    }
    var key = Convert.FromBase64String(masterKeyBase64);
    if (key.Length != 32) {
      throw new InvalidOperationException("AGG_MASTER_KEY must be 32 bytes");
    }
    kek = key;
  }

  public static byte[] Encrypt(byte[] key, ReadOnlySpan<byte> plain, string aad) {
    var blob = new byte[1 + NONCE_SIZE + plain.Length + TAG_SIZE];
    blob[0] = VERSION;
    var nonce = blob.AsSpan(1, NONCE_SIZE);
    RandomNumberGenerator.Fill(nonce);

    using var aes = new AesGcm(key, TAG_SIZE);
    aes.Encrypt(nonce, plain, blob.AsSpan(1 + NONCE_SIZE, plain.Length), blob.AsSpan(blob.Length - TAG_SIZE), Encoding.UTF8.GetBytes(aad));
    return blob;
  }

  public static byte[] Decrypt(byte[] key, ReadOnlySpan<byte> blob, string aad) {
    if (blob.Length < 1 + NONCE_SIZE + TAG_SIZE || blob[0] != VERSION) {
      throw new CryptographicException("unknown blob format");
    }
    var plain = new byte[blob.Length - 1 - NONCE_SIZE - TAG_SIZE];

    using var aes = new AesGcm(key, TAG_SIZE);
    aes.Decrypt(blob.Slice(1, NONCE_SIZE), blob.Slice(1 + NONCE_SIZE, plain.Length), blob[^TAG_SIZE..], plain, Encoding.UTF8.GetBytes(aad));
    return plain;
  }

  public static byte[] NewDek() => RandomNumberGenerator.GetBytes(32);

  // Server-wide secrets (not user data), sealed directly with the master key.
  public static byte[] SealServer(string aad, byte[] plain) => Encrypt(Kek, plain, $"server:{aad}");
  public static byte[] OpenServer(string aad, byte[] blob) => Decrypt(Kek, blob, $"server:{aad}");
  public static byte[] WrapDek(string userId, byte[] dek) => Encrypt(Kek, dek, $"dek:{userId}");
  public static byte[] UnwrapDek(string userId, byte[] wrapped) => Decrypt(Kek, wrapped, $"dek:{userId}");

  public static byte[] Seal(string userId, string aad, ReadOnlySpan<byte> plain) => Encrypt(Dek(userId), plain, aad);
  public static byte[] Open(string userId, string aad, ReadOnlySpan<byte> blob) => Decrypt(Dek(userId), blob, aad);

  public static byte[] SealJson<T>(string userId, string aad, T value) => Seal(userId, aad, JsonSerializer.SerializeToUtf8Bytes(value));
  public static T OpenJson<T>(string userId, string aad, byte[] blob) => JsonSerializer.Deserialize<T>(Open(userId, aad, blob))!;

  public static byte[] SealText(string userId, string aad, string text) => Seal(userId, aad, Encoding.UTF8.GetBytes(text));
  public static string OpenText(string userId, string aad, byte[] blob) => Encoding.UTF8.GetString(Open(userId, aad, blob));

  // Dedupes artifacts within one user without leaking a plain hash of the content.
  public static string Mac(string userId, ReadOnlySpan<byte> data) => Convert.ToHexStringLower(HMACSHA256.HashData(Dek(userId), data));

  public static string NewToken() => Base64Url(RandomNumberGenerator.GetBytes(32));
  public static byte[] Hash(string secret) => SHA256.HashData(Encoding.UTF8.GetBytes(secret));

  public static string Base64Url(byte[] bytes) => Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');

  public static byte[] FromBase64Url(string text) {
    var s = text.Replace('-', '+').Replace('_', '/');
    return Convert.FromBase64String(s + new string('=', (4 - s.Length % 4) % 4));
  }

  public static void ForgetDek(string userId) => deks.TryRemove(userId, out _);

  public static void EvictIdleDeks() {
    var cutoff = DateTime.UtcNow - DEK_IDLE;
    foreach (var (userId, entry) in deks) {
      if (entry.usedAt < cutoff) {
        deks.TryRemove(userId, out _);
      }
    }
  }

  static byte[] Kek => kek ?? throw new InvalidOperationException("Crypto.Init was not called");

  static byte[] Dek(string userId) {
    var dek = deks.TryGetValue(userId, out var cached) ? cached.dek : UnwrapDek(userId, User.GetWrappedDek(userId));
    deks[userId] = (dek, DateTime.UtcNow);
    return dek;
  }
}
