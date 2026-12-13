namespace Aggregator.Plugins;

// Cookie auth + SameSite=Lax still lets other sites send simple POSTs; a custom header forces a CORS preflight.
public class CsrfHeader(RequestDelegate next) {
  public const string HEADER = "X-Requested-With";

  public async Task InvokeAsync(HttpContext context) {
    var request = context.Request;
    var safe = HttpMethods.IsGet(request.Method) || HttpMethods.IsHead(request.Method) || HttpMethods.IsOptions(request.Method);
    if (!safe && request.Path.StartsWithSegments("/api") && !request.Headers.ContainsKey(HEADER)) {
      context.Response.StatusCode = StatusCodes.Status400BadRequest;
      await context.Response.WriteAsJsonAsync(new { error = $"missing {HEADER} header" });
      return;
    }

    await next(context);
  }
}
