using Aggregator.Sockets;

namespace Aggregator.Plugins;

public static class Notifier {
  public static void OnState(LiveSession live, LiveState previous, ILogger logger) {
    if (live.readOnly) {
      return;
    }
    var label = Label(live.info);
    if (previous.waitingUi == null && live.state.waitingUi != null) {
      Send(live, "needs input", live.state.waitingUi.title ?? label, logger);
    } else if (previous.busy && !live.state.busy && !live.state.pending) {
      _ = Task.Run(async () => {
        // A queued prompt is about to start; the run isn't really over.
        if ((await QueueItem.List(live.userId, live.info.id)).Length == 0) {
          Send(live, "done", label, logger);
        }
      });
    }
  }

  public static void OnUiRequest(LiveSession live, ILogger logger) => Send(live, "needs input", Label(live.info), logger);

  public static void OnError(LiveSession live, string? error, ILogger logger) {
    if (!live.readOnly) {
      Send(live, "error", error ?? Label(live.info), logger);
    }
  }

  static string Label(Session s) => s.name ?? s.title ?? s.cwd;

  static void Send(LiveSession live, string what, string body, ILogger logger) {
    var host = live.connection.host;
    var payload = new WebPush.Payload(
      $"{what} · {host.name}",
      body.Length > 120 ? body[..120] + "…" : body,
      $"/s/{host.id}/{live.info.id}",
      live.info.id);
    _ = Task.Run(() => WebPush.SendToUser(live.userId, payload, logger));
  }
}
