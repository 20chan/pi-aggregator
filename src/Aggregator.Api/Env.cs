namespace Aggregator;

public static class Env {
  public static readonly string DB_DIR = Get("AGG_DB_DIR") ?? "../../db";
  public static readonly string? MASTER_KEY = Get("AGG_MASTER_KEY");

  public static readonly string AUTH_AUTHORITY = Get("AUTH_AUTHORITY") ?? "https://auth.example.com";
  public static readonly string AUTH_CLIENT_ID = Get("AUTH_CLIENT_ID") ?? "";
  public static readonly string AUTH_CLIENT_SECRET = Get("AUTH_CLIENT_SECRET") ?? "";

  // Development only: /api/auth/dev-login signs in without OIDC.
  public static readonly bool DEV_LOGIN = Get("AGG_DEV_LOGIN") == "1";

  static string? Get(string name) {
    var value = Environment.GetEnvironmentVariable(name);
    return string.IsNullOrEmpty(value) ? null : value;
  }
}
