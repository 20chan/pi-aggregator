using Aggregator.Sockets;

namespace Aggregator.Plugins;

public static class RetentionJob {
  public static async Task Run() {
    foreach (var user in await User.ListWithRetention()) {
      var cutoff = DateTime.UtcNow.AddDays(-user.retentionDays!.Value);
      foreach (var sessionId in await Session.ListIdsOlderThan(user.id, cutoff)) {
        if (HostHub.Get(user.id, sessionId) != null) {
          continue;
        }
        Artifact.DeleteFiles(user.id, await Session.Delete(user.id, sessionId));
      }
    }
  }
}
