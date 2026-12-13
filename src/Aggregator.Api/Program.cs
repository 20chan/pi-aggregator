using Aggregator;
using Aggregator.Plugins;
using Coravel;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.AspNetCore.HttpOverrides;

Crypto.Init(Env.MASTER_KEY);
Database.Init();

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
builder.Services.AddScheduler();
builder.Services.AddControllers();

builder.Services.Configure<ForwardedHeadersOptions>(options => {
  // Default KnownProxies is loopback only: a reverse proxy on the same machine (caddy).
  options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto | ForwardedHeaders.XForwardedHost;
});

if (Env.AUTH_CLIENT_ID == "" && !(Env.DEV_LOGIN && builder.Environment.IsDevelopment())) {
  throw new InvalidOperationException("AUTH_CLIENT_ID / AUTH_CLIENT_SECRET are required (or AGG_DEV_LOGIN=1 in Development)");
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
if (Env.AUTH_CLIENT_ID != "") {
  authentication.AddOpenIdConnect(options => {
    options.Authority = Env.AUTH_AUTHORITY;
    options.ClientId = Env.AUTH_CLIENT_ID;
    options.ClientSecret = Env.AUTH_CLIENT_SECRET;
    options.ResponseType = "code";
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
  });
}
builder.Services.AddAuthorization();

var app = builder.Build();
app.UseForwardedHeaders();
app.UseExceptionHandler();
app.UseWebSockets(new WebSocketOptions { KeepAliveInterval = TimeSpan.FromSeconds(30) });
app.UseDefaultFiles();
app.UseStaticFiles();
app.UseAuthentication();
app.UseAuthorization();
app.UseMiddleware<CsrfHeader>();

app.Services.UseScheduler(scheduler => {
  scheduler.Schedule(Crypto.EvictIdleDeks).EveryFiveMinutes();
  scheduler.ScheduleAsync(PairingCode.DeleteExpired).Hourly();
});

app.MapControllers();
app.Map("/api/{**rest}", () => Results.NotFound());
app.MapFallbackToFile("index.html");
app.Run();
