using System.Security.Claims;
using Aggregator.Plugins;

namespace Aggregator;

// Who may see or drive a host's sessions. Unknown and forbidden look the same (404) so ids don't leak.
public static class Access {
  public const string READ = "read";
  public const string DRIVE = "drive";
  public const string OWNER = "owner";

  public static async Task<Host> Require(ClaimsPrincipal principal, string hostId, string level) {
    var userId = principal.UserId();
    var host = await Host.Get(hostId) ?? throw new HttpError(404, "host not found");
    if (host.userId == userId) {
      return host;
    }
    throw new HttpError(404, "host not found");
  }
}
