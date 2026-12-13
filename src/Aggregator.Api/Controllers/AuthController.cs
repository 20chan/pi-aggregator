using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Aggregator.Controllers;

[Route("api")]
public class AuthController(IWebHostEnvironment environment): Controller {
  [HttpGet("auth/login")]
  public IActionResult Login([FromQuery] string? redirect) {
    if (Env.AUTH_CLIENT_ID == "") {
      return Redirect($"/api/auth/dev-login?redirect={Uri.EscapeDataString(LocalOnly(redirect))}");
    }
    return Challenge(new AuthenticationProperties { RedirectUri = LocalOnly(redirect) }, Auth.OidcScheme);
  }

  [HttpGet("auth/dev-login")]
  public async Task<IActionResult> DevLogin([FromQuery] string name = "dev", [FromQuery] string? redirect = null) {
    if (!Env.DEV_LOGIN || !environment.IsDevelopment()) {
      return NotFound();
    }

    var user = await Aggregator.User.Upsert($"dev:{name}", $"{name}@dev.local", name);
    await Auth.SignIn(HttpContext, user);
    return Redirect(LocalOnly(redirect));
  }

  [HttpPost("auth/logout")]
  public async Task<IActionResult> Logout() {
    await HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
    return NoContent();
  }

  [Authorize]
  [HttpGet("me")]
  public async Task<IActionResult> Me() {
    var user = await Aggregator.User.Get(HttpContext.User.UserId());
    if (user == null) {
      return Unauthorized();
    }

    var u = user.Value;
    return Ok(new { u.id, u.name, u.email, u.retentionDays });
  }

  // Open redirects are a phishing tool; only same-site paths.
  static string LocalOnly(string? redirect) =>
    redirect != null && redirect.StartsWith('/') && !redirect.StartsWith("//") && !redirect.StartsWith("/\\") ? redirect : "/";
}
