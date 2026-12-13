using System.Security.Cryptography;
using System.Text;
using Aggregator.Plugins;
using Xunit;

namespace Aggregator.Tests;

public class WebPushTest {
  // RFC 8291 §5 and Appendix A.
  [Fact]
  public void MatchesRfc8291Example() {
    var asPublic = Crypto.FromBase64Url("BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8");
    var serverKey = ECDiffieHellman.Create(new ECParameters {
      Curve = ECCurve.NamedCurves.nistP256,
      D = Crypto.FromBase64Url("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw"),
      Q = new ECPoint { X = asPublic[1..33], Y = asPublic[33..65] },
    });

    var body = WebPush.Encrypt(
      Crypto.FromBase64Url("BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4"),
      Crypto.FromBase64Url("BTBZMqHH6r4Tts7J_aSIgg"),
      Encoding.ASCII.GetBytes("When I grow up, I want to be a watermelon"),
      serverKey,
      Crypto.FromBase64Url("DGv6ra1nlYgDCS1FRnbzlw"));

    Assert.Equal(
      "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
      Crypto.Base64Url(body));
  }

  [Fact]
  public void RejectsPointsOffTheCurve() {
    var bad = new byte[65];
    bad[0] = 0x04;
    bad[64] = 1;
    Assert.ThrowsAny<CryptographicException>(() => WebPush.Encrypt(bad, new byte[16], [1]));
  }
}
