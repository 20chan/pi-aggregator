using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Aggregator.Controllers;

[Route("api")]
public class AuthController(IWebHostEnvironment environment): Controller {
  bool DevLogin => Env.DEV_LOGIN && environment.IsDevelopment();

  // Login methods for the login page, and the public URL for the pairing instructions.
  [HttpGet("auth/config")]
  public IActionResult Config() =>
    Ok(new { oidc = Env.ENABLE_AUTH_OAUTH, password = Env.ENABLE_AUTH_PASSWORD, dev = DevLogin, baseUrl = Env.BASE_URL });

  // Where a 401 sends the browser: straight to the provider when OIDC is the only way in.
  [HttpGet("auth/login")]
  public IActionResult Login([FromQuery] string? redirect) {
    var target = LocalOnly(redirect);
    if (Env.ENABLE_AUTH_OAUTH && !Env.ENABLE_AUTH_PASSWORD && !DevLogin) {
      return Challenge(new AuthenticationProperties { RedirectUri = target }, Auth.OidcScheme);
    }
    if (!Env.ENABLE_AUTH_OAUTH && !Env.ENABLE_AUTH_PASSWORD) {
      return Redirect($"/api/auth/dev-login?redirect={Uri.EscapeDataString(target)}");
    }
    return Redirect($"/login?redirect={Uri.EscapeDataString(target)}");
  }

  [HttpGet("auth/oidc")]
  public IActionResult Oidc([FromQuery] string? redirect) {
    if (!Env.ENABLE_AUTH_OAUTH) {
      return NotFound();
    }
    return Challenge(new AuthenticationProperties { RedirectUri = LocalOnly(redirect) }, Auth.OidcScheme);
  }

  public record PasswordLogin([Required] string username, [Required] string password);

  [EnableRateLimiting("login")]
  [HttpPost("auth/password")]
  public async Task<IActionResult> PasswordLoginPost([FromBody] PasswordLogin req) {
    if (!Env.ENABLE_AUTH_PASSWORD) {
      return NotFound();
    }

    var username = req.username.Trim();
    var found = Password.ValidUsername(username) && req.password.Length <= Password.MAX_LENGTH
      ? await Aggregator.User.GetWithPasswordHash(Password.Sub(username))
      : null;
    if (!Password.Verify(req.password, found?.hash) || found == null) {
      return Unauthorized(new { error = "wrong username or password" });
    }

    await Auth.SignIn(HttpContext, found.Value.user);
    return NoContent();
  }

  [HttpGet("auth/dev-login")]
  public async Task<IActionResult> DevLoginGet([FromQuery] string name = "dev", [FromQuery] string? redirect = null) {
    if (!DevLogin) {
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
    // Whether the settings page offers a password change.
    var password = await Aggregator.User.GetPasswordHash(u.id) != null && !Auth.IsEnvUser(u);
    return Ok(new { u.id, u.name, u.email, u.retentionDays, password });
  }

  public record PasswordChange([Required] string current, [Required] string next);

  [Authorize]
  [EnableRateLimiting("login")]
  [HttpPut("me/password")]
  public async Task<IActionResult> ChangePassword([FromBody] PasswordChange req) {
    var id = HttpContext.User.UserId();
    var hash = await Aggregator.User.GetPasswordHash(id);
    if (hash == null) {
      return NotFound(new { error = "this account logs in with OIDC" });
    }
    if (await Aggregator.User.Get(id) is { } user && Auth.IsEnvUser(user)) {
      return Conflict(new { error = "this password is set by AUTH_PASSWORD on the server" });
    }
    if (req.current.Length > Password.MAX_LENGTH || !Password.Verify(req.current, hash)) {
      return BadRequest(new { error = "current password is wrong" });
    }
    if (Password.Problem(req.next) is { } problem) {
      return BadRequest(new { error = $"new password: {problem}" });
    }

    await Aggregator.User.SetPasswordHash(id, Password.Hash(req.next));
    return NoContent();
  }

  // Open redirects are a phishing tool; only same-site paths.
  static string LocalOnly(string? redirect) =>
    redirect != null && redirect.StartsWith('/') && !redirect.StartsWith("//") && !redirect.StartsWith("/\\") ? redirect : "/";
}
