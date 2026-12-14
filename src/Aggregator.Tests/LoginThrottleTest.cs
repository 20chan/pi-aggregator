using Xunit;

namespace Aggregator.Tests;

public class LoginThrottleTest {
  [Fact]
  public void BlocksAfterTenFailuresPerKey() {
    var key = $"ip:test-{Guid.NewGuid()}";
    for (var i = 0; i < 9; i++) {
      LoginThrottle.Fail(key);
    }
    Assert.False(LoginThrottle.Blocked(key));
    LoginThrottle.Fail(key);
    Assert.True(LoginThrottle.Blocked(key));
    Assert.False(LoginThrottle.Blocked($"{key}-other"));
  }
}
