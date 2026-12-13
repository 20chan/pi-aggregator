using Aggregator.Sockets;

namespace Aggregator.Plugins;

// Daily: deletes sessions (with their entries, queue and artifact files) idle longer than the owner's retention.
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
