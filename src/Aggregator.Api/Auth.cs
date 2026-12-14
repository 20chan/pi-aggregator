using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;

namespace Aggregator;

public static class Auth {
  public const string USER_ID_CLAIM = "uid";
  public const string DISABLED = "account disabled";

  public static string UserId(this ClaimsPrincipal principal) =>
    principal.FindFirstValue(USER_ID_CLAIM) ?? throw new UnauthorizedAccessException();

  // OIDC identity → our user row; only our own user id goes into the cookie.
  public static async Task OnTicketReceived(TicketReceivedContext context) {
    var principal = context.Principal!;
    var sub = principal.FindFirstValue("sub") ?? throw new InvalidOperationException("id token has no sub");
    var email = principal.FindFirstValue("email") ?? "";
    var name = principal.FindFirstValue("name") ?? principal.FindFirstValue("preferred_username") ?? email;

    var user = await User.Upsert(sub, email, name);
    if (user.disabledAt != null) {
      context.Fail(DISABLED);
      return;
    }
    if (Env.OAUTH_ROLE_CLAIM is { } claim) {
      await User.SetRole(user.id, RoleFromClaim(principal.FindAll(claim).Select(c => c.Value)));
    } else {
      await User.PromoteIfNoAdmin(user.id);
    }
    context.Principal = Principal(user);
  }

  // Values arrive as one claim per entry, one space-separated string, or a JSON array in one claim.
  public static string RoleFromClaim(IEnumerable<string> values) {
    var entries = values.SelectMany(value => value.TrimStart().StartsWith('[')
      ? JsonSerializer.Deserialize<string[]>(value) ?? []
      : value.Split(' ', StringSplitOptions.RemoveEmptyEntries));
    return entries.Any(e => e.Equals(User.ADMIN, StringComparison.OrdinalIgnoreCase)) ? User.ADMIN : User.MEMBER;
  }

  // Why an admin can't change this user's role on the admin page, or null if they can.
  public static string? RoleSource(User user) =>
    IsEnvUser(user) ? "env" : user.kind == "oauth" && Env.OAUTH_ROLE_CLAIM != null ? "claim" : null;

  // The login cookie stays valid for 30 days; a disabled or deleted account must lose access now.
  public static async Task ValidatePrincipal(CookieValidatePrincipalContext context) {
    var id = context.Principal?.FindFirstValue(USER_ID_CLAIM);
    if (id == null || !await User.IsActive(id)) {
      context.RejectPrincipal();
      await context.HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
    }
  }

  public static ClaimsPrincipal Principal(User user) => new(new ClaimsIdentity([
    new Claim(USER_ID_CLAIM, user.id),
    new Claim("name", user.name),
    new Claim("email", user.email),
  ], CookieAuthenticationDefaults.AuthenticationScheme, "name", null));

  public static Task SignIn(HttpContext context, User user) =>
    context.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme, Principal(user));

  // AUTH_USERNAME / AUTH_PASSWORD: the environment is the source of truth, so this account's
  // password can't be changed anywhere else (it would come back at the next start).
  public static bool IsEnvUser(User user) => Env.AUTH_USERNAME != null && user.sub == Password.Sub(Env.AUTH_USERNAME);

  public static async Task SyncEnvUser() {
    var sub = Password.Sub(Env.AUTH_USERNAME!);
    var existing = await User.GetWithPasswordHash(sub);
    var user = existing?.user ?? await User.Upsert(sub, "", Env.AUTH_USERNAME!);
    await User.SetRole(user.id, User.ADMIN);
    await User.SetDisabled(user.id, false);
    if (existing?.hash is { } hash && Password.Verify(Env.AUTH_PASSWORD!, hash)) {
      return;
    }
    await User.SetPasswordHash(user.id, Password.Hash(Env.AUTH_PASSWORD!));
  }

  public static string OidcScheme => OpenIdConnectDefaults.AuthenticationScheme;
}
