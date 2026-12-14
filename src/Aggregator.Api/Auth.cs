using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;

namespace Aggregator;

public static class Auth {
  public const string USER_ID_CLAIM = "uid";

  public static string UserId(this ClaimsPrincipal principal) =>
    principal.FindFirstValue(USER_ID_CLAIM) ?? throw new UnauthorizedAccessException();

  // OIDC identity → our user row; only our own user id goes into the cookie.
  public static async Task OnTicketReceived(TicketReceivedContext context) {
    var principal = context.Principal!;
    var sub = principal.FindFirstValue("sub") ?? throw new InvalidOperationException("id token has no sub");
    var email = principal.FindFirstValue("email") ?? "";
    var name = principal.FindFirstValue("name") ?? principal.FindFirstValue("preferred_username") ?? email;

    var user = await User.Upsert(sub, email, name);
    context.Principal = Principal(user);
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
    if (existing?.hash is { } hash && Password.Verify(Env.AUTH_PASSWORD!, hash)) {
      return;
    }

    var user = existing?.user ?? await User.Upsert(sub, "", Env.AUTH_USERNAME!);
    await User.SetPasswordHash(user.id, Password.Hash(Env.AUTH_PASSWORD!));
  }

  public static string OidcScheme => OpenIdConnectDefaults.AuthenticationScheme;
}
