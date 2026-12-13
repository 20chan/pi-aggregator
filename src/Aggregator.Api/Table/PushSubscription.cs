namespace Aggregator;

public record struct PushSubscription(string endpoint, string userId, string p256dh, string auth) {
  public static async Task Upsert(string userId, string endpoint, string p256dh, string auth) {
    using var conn = Database.Root();
    using var command = conn.CreateCommand();
    command.CommandText = @"INSERT INTO push_subscription (endpoint, userId, p256dh, auth, createdAt)
      VALUES ($endpoint, $userId, $p256dh, $auth, $now)
      ON CONFLICT (endpoint) DO UPDATE SET userId = excluded.userId, p256dh = excluded.p256dh, auth = excluded.auth";
    command.Parameters.AddWithValue("$endpoint", endpoint);
    command.Parameters.AddWithValue("$userId", userId);
    command.Parameters.AddWithValue("$p256dh", p256dh);
    command.Parameters.AddWithValue("$auth", auth);
    command.Parameters.AddWithValue("$now", Database.Now());
    await command.ExecuteNonQueryAsync();
  }

  public static async Task<PushSubscription[]> List(string userId) {
    using var conn = Database.Root();
    using var command = conn.CreateCommand();
    command.CommandText = "SELECT endpoint, userId, p256dh, auth FROM push_subscription WHERE userId = $userId";
    command.Parameters.AddWithValue("$userId", userId);

    using var reader = await command.ExecuteReaderAsync();
    var result = new List<PushSubscription>();
    while (reader.Read()) {
      result.Add(new(reader.GetString(0), reader.GetString(1), reader.GetString(2), reader.GetString(3)));
    }
    return result.ToArray();
  }

  public static async Task Delete(string endpoint, string? userId = null) {
    using var conn = Database.Root();
    using var command = conn.CreateCommand();
    command.CommandText = "DELETE FROM push_subscription WHERE endpoint = $endpoint AND ($userId IS NULL OR userId = $userId)";
    command.Parameters.AddWithValue("$endpoint", endpoint);
    command.Parameters.AddWithValue("$userId", (object?)userId ?? DBNull.Value);
    await command.ExecuteNonQueryAsync();
  }
}
