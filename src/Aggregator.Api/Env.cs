namespace Aggregator;

public static class Env {
  public static readonly string DB_DIR = Get("AGG_DB_DIR") ?? "../../db";
  public static readonly string? MASTER_KEY = Get("AGG_MASTER_KEY");

  public static readonly bool ENABLE_AUTH_OAUTH = Flag("ENABLE_AUTH_OAUTH");
  public static readonly bool ENABLE_AUTH_PASSWORD = Flag("ENABLE_AUTH_PASSWORD");
  // An account kept in sync with these at every start (see Auth.SyncEnvUser).
  public static readonly string? AUTH_USERNAME = Get("AUTH_USERNAME");
  public static readonly string? AUTH_PASSWORD = Get("AUTH_PASSWORD");

  // Public origin, e.g. "https://pimux.example.com": the OIDC redirect URI and the URL hosts pair with.
  // Unset: taken from the request (X-Forwarded-* from trusted proxies).
  public static readonly string? BASE_URL = Get("BASE_URL")?.TrimEnd('/');

  public static readonly string AUTH_AUTHORITY = Get("AUTH_AUTHORITY") ?? "";
  public static readonly string OAUTH_CLIENT_ID = Get("OAUTH_CLIENT_ID") ?? "";
  public static readonly string OAUTH_CLIENT_SECRET = Get("OAUTH_CLIENT_SECRET") ?? "";
  // Claim (in the id token or userinfo) that sets the role at every OAuth login: "admin" in it
  // makes an admin, anything else a member. Unset: admins assign roles on the admin page.
  public static readonly string? OAUTH_ROLE_CLAIM = Get("OAUTH_ROLE_CLAIM");

  // CIDRs whose X-Forwarded-* headers are trusted, e.g. "172.16.0.0/12" for a proxy on a docker network.
  public static readonly string[] TRUSTED_PROXIES = (Get("AGG_TRUSTED_PROXIES") ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

  // Development only: /api/auth/dev-login signs in without OIDC.
  public static readonly bool DEV_LOGIN = Get("AGG_DEV_LOGIN") == "1";

  static bool Flag(string name) => Get(name)?.ToLowerInvariant() is "1" or "true";

  static string? Get(string name) {
    var value = Environment.GetEnvironmentVariable(name);
    return string.IsNullOrEmpty(value) ? null : value;
  }
}
