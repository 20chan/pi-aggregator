using System.Security.Cryptography;
using System.Text;
using Xunit;

namespace Aggregator.Tests;

public class CryptoTest {
  static readonly byte[] KEY = RandomNumberGenerator.GetBytes(32);

  [Fact]
  public void RoundTrips() {
    var blob = Crypto.Encrypt(KEY, "hello"u8, "entry:a");
    Assert.Equal("hello", Encoding.UTF8.GetString(Crypto.Decrypt(KEY, blob, "entry:a")));
  }

  [Fact]
  public void RejectsSwappedAad() {
    var blob = Crypto.Encrypt(KEY, "hello"u8, "entry:a");
    Assert.ThrowsAny<CryptographicException>(() => Crypto.Decrypt(KEY, blob, "entry:b"));
  }

  [Fact]
  public void RejectsTamperedCiphertext() {
    var blob = Crypto.Encrypt(KEY, "hello"u8, "entry:a");
    blob[14] ^= 1;
    Assert.ThrowsAny<CryptographicException>(() => Crypto.Decrypt(KEY, blob, "entry:a"));
  }

  [Fact]
  public void NoncesDiffer() {
    Assert.NotEqual(Crypto.Encrypt(KEY, "x"u8, "a"), Crypto.Encrypt(KEY, "x"u8, "a"));
  }
}
