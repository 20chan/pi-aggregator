namespace Aggregator;

public record struct HiddenSession(string id, string hostId, string? title, DateTime hiddenAt) {
  public static async Task<HiddenSession[]> List(string userId) {
    using var conn = Database.User(userId);
    using var command = conn.CreateCommand();
    command.CommandText = "SELECT id, hostId, title, hiddenAt FROM hidden_session ORDER BY hiddenAt DESC";

    using var reader = await command.ExecuteReaderAsync();
    var result = new List<HiddenSession>();
    while (reader.Read()) {
      result.Add(new(reader.GetString(0), reader.GetString(1), reader.IsDBNull(2) ? null : reader.GetString(2), reader.ReadTime(3)));
    }
    return result.ToArray();
  }

  public static async Task<HashSet<string>> Ids(string userId) =>
    (await List(userId)).Select(h => h.id).ToHashSet();

  public static async Task Add(string userId, string hostId, string id, string? title) {
    using var conn = Database.User(userId);
    using var command = conn.CreateCommand();
    command.CommandText = @"INSERT INTO hidden_session (id, hostId, title, hiddenAt) VALUES ($id, $hostId, $title, $now)
      ON CONFLICT (id) DO UPDATE SET title = excluded.title, hiddenAt = excluded.hiddenAt";
    command.Parameters.AddWithValue("$id", id);
    command.Parameters.AddWithValue("$hostId", hostId);
    command.Parameters.AddWithValue("$title", (object?)title ?? DBNull.Value);
    command.Parameters.AddWithValue("$now", Database.Now());
    await command.ExecuteNonQueryAsync();
  }

  public static async Task<bool> Remove(string userId, string id) {
    using var conn = Database.User(userId);
    using var command = conn.CreateCommand();
    command.CommandText = "DELETE FROM hidden_session WHERE id = $id";
    command.Parameters.AddWithValue("$id", id);
    return await command.ExecuteNonQueryAsync() > 0;
  }
}
