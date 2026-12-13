using System.Text.Json;
using Microsoft.AspNetCore.Diagnostics;

namespace Aggregator.Plugins;

public class GlobalExceptionHandler(ILogger<GlobalExceptionHandler> logger): IExceptionHandler {
  public async ValueTask<bool> TryHandleAsync(
    HttpContext context,
    Exception exception,
    CancellationToken cancellationToken
  ) {
    var status = exception switch {
      UnauthorizedAccessException => 401,
      HttpError e => e.status,
      _ => 500,
    };
    if (status == 500) {
      logger.LogError(exception, "unhandled {Method} {Path}", context.Request.Method, context.Request.Path);
    }

    context.Response.StatusCode = status;
    context.Response.ContentType = "application/json";

    var result = JsonSerializer.Serialize(new { error = status == 500 ? "internal error" : exception.Message });
    await context.Response.WriteAsync(result, cancellationToken);

    return true;
  }
}

public class HttpError(int status, string message): Exception(message) {
  public readonly int status = status;
}
