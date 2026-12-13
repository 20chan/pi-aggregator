using System.ComponentModel.DataAnnotations;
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
