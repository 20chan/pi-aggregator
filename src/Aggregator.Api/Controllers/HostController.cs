using System.ComponentModel.DataAnnotations;
using System.Text.Json.Nodes;
using Aggregator.Plugins;
using Aggregator.Sockets;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Aggregator.Controllers;

[Authorize]
[Route("api/hosts")]
public class HostController: Controller {
  [HttpGet("")]
  public async Task<IActionResult> List() {
    var hosts = await Host.List(HttpContext.User.UserId());
    return Ok(hosts.Select(h => new {
      h.id,
      h.name,
      h.lastSeenAt,
      h.revokedAt,
      h.createdAt,
      online = HostHub.IsOnline(h.id),
      daemon = HostHub.Daemon(h.id) != null,
    }));
  }

  [HttpPost("pairing-codes")]
  public async Task<IActionResult> CreatePairingCode() {
    var userId = HttpContext.User.UserId();
    var (code, expiresAt) = await PairingCode.Create(userId);
    await Audit.Add(userId, null, null, "pairing-code.create");
    return Ok(new { code, expiresAt });
  }

  public record PairRequest([Required] string code, [Required] string hostName);

  [AllowAnonymous]
  [EnableRateLimiting("pair")]
  [HttpPost("pair")]
  public async Task<IActionResult> Pair([FromBody] PairRequest req) {
    var hostName = req.hostName.Trim();
    if (hostName.Length is 0 or > 64) {
      return BadRequest(new { error = "hostName must be 1-64 characters" });
    }

    var userId = await PairingCode.Consume(req.code);
    if (userId == null) {
      return BadRequest(new { error = "invalid or expired pairing code" });
    }

    var (host, token) = await Host.Create(userId, hostName);
    await Audit.Add(userId, host.id, null, "host.pair");
    return Ok(new { hostId = host.id, hostName = host.name, token });
  }

  [HttpGet("{id}/resumable")]
  public async Task<IActionResult> Resumable(string id) {
    var host = await Access.Require(HttpContext.User, id, Access.OWNER);
    var result = await RequireDaemon(host.id).Request(new JsonObject { ["type"] = "listResumable" });
    return Content(result.GetRawText(), "application/json");
  }

  public record SpawnRequest([Required] string cwd, string? sessionFile);

  // Starts a headless pi on the host (new session in cwd, or resumes sessionFile).
  [HttpPost("{id}/spawn")]
  public async Task<IActionResult> Spawn(string id, [FromBody] SpawnRequest req) {
    var host = await Access.Require(HttpContext.User, id, Access.OWNER);
    var daemon = RequireDaemon(host.id);
    await Audit.Add(HttpContext.User.UserId(), host.id, null, req.sessionFile == null ? "spawn" : "resume");
    var cmd = new JsonObject { ["type"] = "spawn", ["cwd"] = req.cwd };
    if (req.sessionFile != null) {
      cmd["sessionFile"] = req.sessionFile;
    }
    var result = await daemon.Request(cmd, TimeSpan.FromSeconds(90));
    return Content(result.GetRawText(), "application/json");
  }

  static HostConnection RequireDaemon(string hostId) =>
    HostHub.Daemon(hostId) ?? throw new HttpError(409, "no pi-agg host daemon is running on this machine");

  public record RenameRequest([Required] string name);

  [HttpPatch("{id}")]
  public async Task<IActionResult> Rename(string id, [FromBody] RenameRequest req) {
    var name = req.name.Trim();
    if (name.Length is 0 or > 64) {
      return BadRequest(new { error = "name must be 1-64 characters" });
    }
    return await Host.Rename(HttpContext.User.UserId(), id, name) ? NoContent() : NotFound();
  }

  [HttpDelete("{id}")]
  public async Task<IActionResult> Revoke(string id) {
    var userId = HttpContext.User.UserId();
    if (!await Host.Revoke(userId, id)) {
      return NotFound();
    }
    HostHub.CloseHost(id);
    await Audit.Add(userId, id, null, "host.revoke");
    return NoContent();
  }
}
