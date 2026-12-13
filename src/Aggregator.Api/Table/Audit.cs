namespace Aggregator;

// Who did what to which session. Never stores prompt or output content.
public record struct Audit(
  long id,
  string userId,
  string userName,
  string? hostId,
  string? sessionId,
  string action,
  DateTime ts
) {
  public static async Task Add(string userId, string? hostId, string? sessionId, string action) {
    using var conn = Database.Root();
    using var command = conn.CreateCommand();
    command.CommandText = "INSERT INTO audit (userId, hostId, sessionId, action, ts) VALUES ($userId, $hostId, $sessionId, $action, $ts)";
    command.Parameters.AddWithValue("$userId", userId);
    command.Parameters.AddWithValue("$hostId", (object?)hostId ?? DBNull.Value);
    command.Parameters.AddWithValue("$sessionId", (object?)sessionId ?? DBNull.Value);
    command.Parameters.AddWithValue("$action", action);
    command.Parameters.AddWithValue("$ts", Database.Now());
    await command.ExecuteNonQueryAsync();
  }

  public static async Task<Audit[]> ListForHost(string hostId, int limit) {
    using var conn = Database.Root();
    using var command = conn.CreateCommand();
    command.CommandText = @"SELECT a.id, a.userId, u.name, a.hostId, a.sessionId, a.action, a.ts
      FROM audit a JOIN user u ON u.id = a.userId
      WHERE a.hostId = $hostId
      ORDER BY a.id DESC LIMIT $limit";
    command.Parameters.AddWithValue("$hostId", hostId);
    command.Parameters.AddWithValue("$limit", limit);

    using var reader = await command.ExecuteReaderAsync();
    var result = new List<Audit>();
    while (reader.Read()) {
      result.Add(new Audit(reader.GetInt64(0), reader.GetString(1), reader.GetString(2), reader.GetStringOrNull(3), reader.GetStringOrNull(4), reader.GetString(5), reader.ReadTime(6)));
    }
    return result.ToArray();
  }
}
