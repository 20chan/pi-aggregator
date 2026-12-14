using System.Collections.Concurrent;

namespace Aggregator;

// Failed password checks per key (client IP, or user for password changes), in fixed one-minute
// windows. Only failures count, so teammates behind one office IP don't lock each other out.
public static class LoginThrottle {
  const int MAX_FAILURES = 10;
  static readonly TimeSpan WINDOW = TimeSpan.FromMinutes(1);
  static readonly ConcurrentDictionary<string, (int count, DateTime start)> failures = new();

  public static bool Blocked(string key) =>
    failures.TryGetValue(key, out var entry) && DateTime.UtcNow - entry.start < WINDOW && entry.count >= MAX_FAILURES;

  public static void Fail(string key) {
    var now = DateTime.UtcNow;
    failures.AddOrUpdate(key, (1, now), (_, entry) => now - entry.start < WINDOW ? (entry.count + 1, entry.start) : (1, now));
    // Bounded memory under a spray of addresses: drop expired windows once the table is large.
    if (failures.Count > 10_000) {
      foreach (var (k, entry) in failures) {
        if (now - entry.start >= WINDOW) {
          failures.TryRemove(k, out _);
        }
      }
    }
  }
}
