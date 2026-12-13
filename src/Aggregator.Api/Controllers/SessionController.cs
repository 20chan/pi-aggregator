using System.Text;
using System.Text.Json.Nodes;
using Aggregator.Sockets;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Aggregator.Controllers;

[Authorize]
[Route("api")]
public class SessionController: Controller {
  const int LIST_LIMIT = 300;

  [HttpGet("sessions")]
  public async Task<IActionResult> List() {
    var hosts = await VisibleHosts();
    var result = new JsonArray();
    foreach (var group in hosts.GroupBy(h => h.userId)) {
      var byId = group.ToDictionary(h => h.id);
      foreach (var session in await Session.List(group.Key, byId.Keys.ToArray(), LIST_LIMIT)) {
        result.Add(Summary(byId[session.hostId], session));
      }
    }
    return Content(result.ToJsonString(), "application/json");
  }

  [HttpGet("hosts/{hostId}/sessions/{sessionId}")]
  public async Task<IActionResult> Get(string hostId, string sessionId) {
    var (host, session) = await Resolve(hostId, sessionId);
    return Content(Summary(host, session).ToJsonString(), "application/json");
  }

  [HttpGet("hosts/{hostId}/sessions/{sessionId}/entries")]
  public async Task<IActionResult> Entries(string hostId, string sessionId, [FromQuery] long after = 0) {
    var (host, session) = await Resolve(hostId, sessionId);
    var entries = await Entry.List(host.userId, session.id, after);
    return Content(EntriesJson(entries), "application/json");
  }

  // Live transcript. Resumes after Last-Event-ID (sent by EventSource on reconnect) or ?after=.
  [HttpGet("hosts/{hostId}/sessions/{sessionId}/events")]
  public async Task Events(string hostId, string sessionId, [FromQuery] long after = 0) {
    var (host, session) = await Resolve(hostId, sessionId);
    if (long.TryParse(Request.Headers["Last-Event-ID"], out var lastEventId)) {
      after = lastEventId;
    }

    var topic = Sockets.Events.SessionTopic(host.userId, session.id);
    var channel = Sockets.Events.Subscribe(topic);
    try {
      Sockets.Events.Begin(HttpContext);
      var maxSeq = after;
      foreach (var entry in await Entry.List(host.userId, session.id, after)) {
        await Sockets.Events.Write(HttpContext, new SseEvent("entry", $"{{\"seq\":{entry.seq},\"entry\":{entry.json}}}", entry.seq));
        maxSeq = entry.seq;
      }
      var live = HostHub.Get(host.userId, session.id);
      await Sockets.Events.Write(HttpContext, new SseEvent("state", HostHub.StateJson(live, live?.info ?? session).ToJsonString()));
      await Response.Body.FlushAsync();

      // Entries published while the backlog was read would otherwise arrive twice.
      await Sockets.Events.Stream(HttpContext, channel, e => e.id == null || e.id > maxSeq);
    } catch (OperationCanceledException) {
      // browser went away
    } finally {
      Sockets.Events.Unsubscribe(channel, topic);
    }
  }

  // Overview: a nudge whenever anything on a visible host changes.
  [HttpGet("events")]
  public async Task HostEvents() {
    var topics = (await VisibleHosts()).Select(h => Sockets.Events.HostTopic(h.id)).ToArray();
    var channel = Sockets.Events.Subscribe(topics);
    try {
      Sockets.Events.Begin(HttpContext);
      await Response.WriteAsync(": hello\n\n");
      await Response.Body.FlushAsync();
      await Sockets.Events.Stream(HttpContext, channel);
    } catch (OperationCanceledException) {
      // browser went away
    } finally {
      Sockets.Events.Unsubscribe(channel, topics);
    }
  }

  async Task<Host[]> VisibleHosts() => await Host.List(HttpContext.User.UserId());

  async Task<(Host host, Session session)> Resolve(string hostId, string sessionId, string level = Access.READ) {
    var host = await Access.Require(HttpContext.User, hostId, level);
    var session = await Session.Get(host.userId, sessionId);
    if (session == null || session.Value.hostId != host.id) {
      throw new Plugins.HttpError(404, "session not found");
    }
    return (host, session.Value);
  }

  static JsonObject Summary(Host host, Session session) {
    var summary = HostHub.StateJson(HostHub.Get(host.userId, session.id), session);
    summary["id"] = session.id;
    summary["hostId"] = host.id;
    summary["hostName"] = host.name;
    summary["parentSessionId"] = session.parentSessionId;
    summary["runId"] = session.runId;
    summary["status"] = session.status;
    summary["createdAt"] = session.createdAt;
    summary["updatedAt"] = session.updatedAt;
    return summary;
  }

  static string EntriesJson(Entry[] entries) {
    var sb = new StringBuilder("[");
    for (var i = 0; i < entries.Length; i++) {
      if (i > 0) {
        sb.Append(',');
      }
      sb.Append($"{{\"seq\":{entries[i].seq},\"entry\":{entries[i].json}}}");
    }
    return sb.Append(']').ToString();
  }
}
