using System.Security.Claims;
using Aggregator.Plugins;

namespace Aggregator;

public static class Access {
  public const string READ = "read";
  public const string DRIVE = "drive";
  public const string OWNER = "owner";

  static int Rank(string? level) => level switch {
    READ => 1,
    DRIVE => 2,
    OWNER => 3,
    _ => 0,
  };

  public static async Task<string?> LevelOf(Host host, string userId) =>
    host.userId == userId ? OWNER : await HostAcl.Level(host.id, userId);

  // No access looks like a missing host (404) so ids don't leak; too little access is a 403.
  public static async Task<(Host host, string level)> Require(ClaimsPrincipal principal, string hostId, string level) {
    var host = await Host.Get(hostId) ?? throw new HttpError(404, "host not found");
    var actual = await LevelOf(host, principal.UserId());
    if (actual == null) {
      throw new HttpError(404, "host not found");
    }
    if (Rank(actual) < Rank(level)) {
      throw new HttpError(403, level == OWNER ? "only the host owner can do this" : "you have read-only access to this host");
    }
    return (host, actual);
  }
}
