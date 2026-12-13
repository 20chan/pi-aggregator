using System.ComponentModel.DataAnnotations;
using Aggregator.Plugins;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Aggregator.Controllers;

[Authorize]
[Route("api/push")]
public class PushController(ILogger<PushController> logger): Controller {
  [HttpGet("key")]
  public IActionResult Key() => Ok(new { publicKey = WebPush.PublicKey });

  public record SubscriptionKeys([Required] string p256dh, [Required] string auth);
  public record SubscribeRequest([Required] string endpoint, [Required] SubscriptionKeys keys);

  [HttpPost("subscriptions")]
  public async Task<IActionResult> Subscribe([FromBody] SubscribeRequest req) {
    if (!Uri.TryCreate(req.endpoint, UriKind.Absolute, out var uri) || uri.Scheme != "https") {
      return BadRequest(new { error = "endpoint must be an https URL" });
    }
    await PushSubscription.Upsert(HttpContext.User.UserId(), req.endpoint, req.keys.p256dh, req.keys.auth);
    return NoContent();
  }

  public record UnsubscribeRequest([Required] string endpoint);

  [HttpPost("subscriptions/delete")]
  public async Task<IActionResult> Unsubscribe([FromBody] UnsubscribeRequest req) {
    await PushSubscription.Delete(req.endpoint, HttpContext.User.UserId());
    return NoContent();
  }

  [HttpPost("test")]
  public async Task<IActionResult> Test() {
    await WebPush.SendToUser(HttpContext.User.UserId(), new WebPush.Payload("pi aggregator", "Notifications work on this device.", "/settings", "test"), logger);
    return NoContent();
  }
}
