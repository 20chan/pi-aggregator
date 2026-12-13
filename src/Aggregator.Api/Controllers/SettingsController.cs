using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Aggregator.Controllers;

[Authorize]
[Route("api/settings")]
public class SettingsController: Controller {
  // null = keep forever (the default).
  public record RetentionRequest(int? days);

  [HttpPut("retention")]
  public async Task<IActionResult> SetRetention([FromBody] RetentionRequest req) {
    if (req.days is < 1 or > 36500) {
      return BadRequest(new { error = "days must be 1-36500, or null for forever" });
    }
    var userId = HttpContext.User.UserId();
    await Aggregator.User.SetRetention(userId, req.days);
    await Audit.Add(userId, null, null, req.days == null ? "retention.forever" : $"retention.{req.days}d");
    return NoContent();
  }
}
