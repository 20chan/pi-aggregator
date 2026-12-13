using System.Collections.Concurrent;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Aggregator.Sockets;

// Sends the head of a session's queue once its agent has settled (idle, nothing pending in pi, no dialog open).
public static class QueueDispatcher {
  static readonly ConcurrentDictionary<string, SemaphoreSlim> locks = new();
  // If a dispatched prompt never makes the agent busy (e.g. an extension command handled it), stop waiting.
  static readonly TimeSpan BUSY_GRACE = TimeSpan.FromSeconds(5);

  public static bool Idle(LiveSession live) =>
    !live.state.busy && !live.state.pending && live.state.waitingUi == null && !live.dispatching;

  // Never await this from the host socket's receive loop: the prompt's `result` arrives on that same loop.
  public static void Kick(LiveSession live, ILogger logger) {
    _ = Task.Run(async () => {
      try {
        await OnState(live);
      } catch (Exception e) {
        logger.LogError(e, "queue dispatch failed for {SessionId}", live.info.id);
      }
    });
  }

  static async Task OnState(LiveSession live) {
    if (live.readOnly || !Idle(live)) {
      return;
    }

    var gate = locks.GetOrAdd($"{live.userId}/{live.info.id}", _ => new SemaphoreSlim(1, 1));
    await gate.WaitAsync();
    try {
      if (!Idle(live)) {
        return;
      }
      var item = await QueueItem.TakeFirst(live.userId, live.info.id);
      if (item == null) {
        return;
      }
      await PublishQueue(live.userId, live.info.id);

      live.dispatching = true;
      try {
        await SendPrompt(live, item.Value.text, item.Value.artifactIds, null);
      } catch {
        // Put it back at the head rather than lose the user's prompt.
        live.dispatching = false;
        var restored = await QueueItem.Add(live.userId, live.info.id, item.Value.text, item.Value.artifactIds);
        var rest = (await QueueItem.List(live.userId, live.info.id)).Select(q => q.id).Where(id => id != restored.id);
        await QueueItem.Reorder(live.userId, live.info.id, [restored.id, .. rest]);
        await PublishQueue(live.userId, live.info.id);
        return;
      }
      _ = Task.Run(async () => {
        await Task.Delay(BUSY_GRACE);
        if (live.dispatching) {
          live.dispatching = false;
          await OnState(live);
        }
      });
    } finally {
      gate.Release();
    }
  }

  public static async Task<JsonElement> SendPrompt(LiveSession live, string text, string[] artifactIds, string? deliverAs) {
    var content = new JsonArray();
    if (text.Length > 0) {
      content.Add(new JsonObject { ["type"] = "text", ["text"] = text });
    }
    foreach (var artifactId in artifactIds) {
      var artifact = await Artifact.Read(live.userId, artifactId);
      if (artifact != null) {
        content.Add(new JsonObject {
          ["type"] = "image",
          ["mimeType"] = artifact.Value.mime,
          ["data"] = Convert.ToBase64String(artifact.Value.data),
        });
      }
    }

    var message = new JsonObject { ["type"] = "prompt", ["sessionId"] = live.info.id, ["content"] = content };
    if (deliverAs != null) {
      message["deliverAs"] = deliverAs;
    }
    return await live.connection.Request(message);
  }

  public static async Task PublishQueue(string userId, string sessionId) {
    var items = await QueueItem.List(userId, sessionId);
    Events.Publish(Events.SessionTopic(userId, sessionId), new SseEvent("queue", QueueJson(items)));
  }

  public static string QueueJson(QueueItem[] items) =>
    JsonSerializer.Serialize(items.Select(q => new { q.id, q.text, q.artifactIds, q.createdAt }), JsonSerializerOptions.Web);
}
