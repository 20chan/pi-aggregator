using Xunit;

namespace Aggregator.Tests;

public class RoleClaimTest {
  [Theory]
  [InlineData(new[] { "admin" }, "admin")]
  [InlineData(new[] { "Admin" }, "admin")]
  [InlineData(new[] { "member", "admin" }, "admin")]
  [InlineData(new[] { "dev admin" }, "admin")]
  [InlineData(new[] { "[\"ops\",\"admin\"]" }, "admin")]
  [InlineData(new[] { "member" }, "member")]
  [InlineData(new[] { "administrators" }, "member")]
  [InlineData(new string[0], "member")]
  public void AdminOnlyWhenTheClaimSaysSo(string[] values, string role) {
    Assert.Equal(role, Auth.RoleFromClaim(values));
  }
}
