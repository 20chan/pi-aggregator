using Xunit;

namespace Aggregator.Tests;

public class PairingCodeTest {
  [Theory]
  [InlineData("k7qm-2xpa", "K7QM2XPA")]
  [InlineData(" K7QM 2XPA ", "K7QM2XPA")]
  [InlineData("K7QM-2XP0", "K7QM2XP")]
  public void Normalizes(string input, string expected) {
    Assert.Equal(expected, PairingCode.Normalize(input));
  }
}
