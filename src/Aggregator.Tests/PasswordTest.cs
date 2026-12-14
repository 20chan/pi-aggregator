using Xunit;

namespace Aggregator.Tests;

public class PasswordTest {
  [Fact]
  public void VerifiesOnlyTheRightPassword() {
    var hash = Password.Hash("correct horse");
    Assert.StartsWith("pbkdf2-sha256$600000$", hash);
    Assert.True(Password.Verify("correct horse", hash));
    Assert.False(Password.Verify("correct horsE", hash));
    Assert.NotEqual(hash, Password.Hash("correct horse"));
  }

  [Fact]
  public void UnknownUserOrBrokenHashNeverVerifies() {
    Assert.False(Password.Verify("anything", null));
    Assert.False(Password.Verify("anything", "md5$abc"));
  }

  [Theory]
  [InlineData("alice", true)]
  [InlineData("a.b_c-9", true)]
  [InlineData("", false)]
  [InlineData("al ice", false)]
  [InlineData("alice@x", false)]
  public void Usernames(string username, bool valid) {
    Assert.Equal(valid, Password.ValidUsername(username));
  }
}
