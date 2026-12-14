using Aggregator;
using System.Threading.RateLimiting;
using Aggregator.Plugins;
using Aggregator.Sockets;
using Coravel;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.HttpOverrides;

Crypto.Init(Env.MASTER_KEY);
Database.Init();
// Before anything that touches a running server's state (sessions go offline at startup).
if (args is ["user", .. var userArgs]) {
  return await UserCli.Run(userArgs);
}
await Database.MarkAllSessionsOffline();
await WebPush.Init();

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
builder.Services.AddScheduler();
builder.Services.AddControllers();

builder.Services.Configure<ForwardedHeadersOptions>(options => {
  options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto | ForwardedHeaders.XForwardedHost;
  // Loopback is trusted by default; in a container the proxy arrives from the docker network instead.
  foreach (var network in Env.TRUSTED_PROXIES) {
    options.KnownIPNetworks.Add(System.Net.IPNetwork.Parse(network));
  }
});
// Default key storage is the container's home dir: every restart would log everyone out.
builder.Services.AddDataProtection().PersistKeysToFileSystem(new DirectoryInfo(Path.Combine(Env.DB_DIR, "keys")));

if (!Env.ENABLE_OIDC && !Env.ENABLE_PASSWORD && !(Env.DEV_LOGIN && builder.Environment.IsDevelopment())) {
  throw new InvalidOperationException("no login method: set ENABLE_OIDC=1 and/or ENABLE_PASSWORD=1 (or AGG_DEV_LOGIN=1 in Development)");
}
if (Env.ENABLE_OIDC && (Env.AUTH_AUTHORITY == "" || Env.AUTH_CLIENT_ID == "" || Env.AUTH_CLIENT_SECRET == "")) {
  throw new InvalidOperationException("ENABLE_OIDC=1 needs AUTH_AUTHORITY, AUTH_CLIENT_ID and AUTH_CLIENT_SECRET");
}
if (Env.BASE_URL != null && !(Uri.TryCreate(Env.BASE_URL, UriKind.Absolute, out var baseUrl)
    && baseUrl.Scheme is "http" or "https" && baseUrl.AbsolutePath == "/" && baseUrl.Query == "")) {
  throw new InvalidOperationException($"BASE_URL must be an origin like https://agg.example.com (no path), got {Env.BASE_URL}");
}

var authentication = builder.Services.AddAuthentication(options => {
  options.DefaultScheme = CookieAuthenticationDefaults.AuthenticationScheme;
})
  .AddCookie(options => {
    options.Cookie.Name = "agg";
    options.Cookie.HttpOnly = true;
    options.Cookie.SameSite = SameSiteMode.Lax;
    options.Cookie.SecurePolicy = builder.Environment.IsDevelopment() ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
    options.ExpireTimeSpan = TimeSpan.FromDays(30);
    options.SlidingExpiration = true;
    // An SPA + API: answer with status codes, never redirect.
    options.Events.OnRedirectToLogin = context => {
      context.Response.StatusCode = StatusCodes.Status401Unauthorized;
      return Task.CompletedTask;
    };
    options.Events.OnRedirectToAccessDenied = context => {
      context.Response.StatusCode = StatusCodes.Status403Forbidden;
      return Task.CompletedTask;
    };
  });
if (Env.ENABLE_OIDC) {
  authentication.AddOpenIdConnect(options => {
    options.Authority = Env.AUTH_AUTHORITY;
    options.ClientId = Env.AUTH_CLIENT_ID;
    options.ClientSecret = Env.AUTH_CLIENT_SECRET;
    options.ResponseType = "code";
    // form_post would make the callback a cross-site POST, which CsrfHeader rejects.
    options.ResponseMode = "query";
    options.UsePkce = true;
    options.CallbackPath = "/api/auth/callback";
    options.Scope.Clear();
    options.Scope.Add("openid");
    options.Scope.Add("profile");
    options.Scope.Add("email");
    options.MapInboundClaims = false;
    options.GetClaimsFromUserInfoEndpoint = true;
    options.SaveTokens = false;
    options.Events.OnTicketReceived = Auth.OnTicketReceived;
    if (Env.BASE_URL != null) {
      options.Events.OnRedirectToIdentityProvider = context => {
        context.ProtocolMessage.RedirectUri = Env.BASE_URL + options.CallbackPath;
        return Task.CompletedTask;
      };
    }
    // Expired or replayed callbacks (e.g. browser back button) are user errors, not server errors.
    options.Events.OnRemoteFailure = async context => {
      context.HandleResponse();
      context.Response.StatusCode = StatusCodes.Status400BadRequest;
      context.Response.ContentType = "text/html; charset=utf-8";
      await context.Response.WriteAsync("<p>Login failed or expired.</p><p><a href=\"/api/auth/login\">Try again</a></p>");
    };
  });
}
builder.Services.AddAuthorization();
builder.Services.AddRateLimiter(options => {
  options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
  options.AddPolicy("pair", context => RateLimitPartition.GetFixedWindowLimiter(
    context.Connection.RemoteIpAddress?.ToString() ?? "",
    _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1) }));
  options.AddPolicy("login", context => RateLimitPartition.GetFixedWindowLimiter(
    context.Connection.RemoteIpAddress?.ToString() ?? "",
    _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1) }));
});

var app = builder.Build();
app.UseForwardedHeaders();
app.UseExceptionHandler();
app.UseWebSockets(new WebSocketOptions { KeepAliveInterval = TimeSpan.FromSeconds(30) });
app.UseDefaultFiles();
app.UseStaticFiles();
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();
app.UseMiddleware<CsrfHeader>();

app.Services.UseScheduler(scheduler => {
  scheduler.Schedule(Crypto.EvictIdleDeks).EveryFiveMinutes();
  scheduler.ScheduleAsync(PairingCode.DeleteExpired).Hourly();
  scheduler.ScheduleAsync(RetentionJob.Run).DailyAtHour(4).PreventOverlapping("retention");
});

app.MapControllers();
app.Map("/ws/host", (HttpContext context, ILogger<HostConnection> logger) => HostSocket.Handle(context, logger));
app.Map("/api/{**rest}", () => Results.NotFound());
app.MapFallbackToFile("index.html");
app.Run();
return 0;
