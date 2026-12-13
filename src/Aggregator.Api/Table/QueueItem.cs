using Microsoft.Data.Sqlite;

namespace Aggregator;

// Prompts waiting for the agent to settle. Server-owned so they stay editable (pi's own queue isn't).
public record struct QueueItem(string id, string sessionId, double pos, string text, string[] artifactIds, DateTime createdAt) {
  record Secret(string text, string[] artifactIds);

  static QueueItem Read(string userId, SqliteDataReader reader) {
    var id = reader.GetString(0);
    var secret = Crypto.OpenJson<Secret>(userId, $"queue:{id}", (byte[])reader[3]);
    return new(id, reader.GetString(1), reader.GetDouble(2), secret.text, secret.artifactIds, reader.ReadTime(4));
  }

  public static async Task<QueueItem> Add(string userId, string sessionId, string text, string[] artifactIds) {
    var id = Database.NewId();
    using var conn = Database.User(userId);
    using var command = conn.CreateCommand();
    command.CommandText = @"INSERT INTO queue_item (id, sessionId, pos, enc, createdAt, updatedAt)
      VALUES ($id, $sessionId, COALESCE((SELECT MAX(pos) FROM queue_item WHERE sessionId = $sessionId), 0) + 1, $enc, $now, $now)
      RETURNING id, sessionId, pos, enc, createdAt";
    command.Parameters.AddWithValue("$id", id);
    command.Parameters.AddWithValue("$sessionId", sessionId);
    command.Parameters.AddWithValue("$enc", Crypto.SealJson(userId, $"queue:{id}", new Secret(text, artifactIds)));
    command.Parameters.AddWithValue("$now", Database.Now());

    using var reader = await command.ExecuteReaderAsync();
    reader.Read();
    return Read(userId, reader);
  }

  public static async Task<QueueItem[]> List(string userId, string sessionId) {
    using var conn = Database.User(userId);
    using var command = conn.CreateCommand();
    command.CommandText = "SELECT id, sessionId, pos, enc, createdAt FROM queue_item WHERE sessionId = $sessionId ORDER BY pos";
    command.Parameters.AddWithValue("$sessionId", sessionId);

    using var reader = await command.ExecuteReaderAsync();
    var result = new List<QueueItem>();
    while (reader.Read()) {
      result.Add(Read(userId, reader));
    }
    return result.ToArray();
  }

  public static async Task<bool> UpdateText(string userId, string sessionId, string id, string text) {
    var existing = (await List(userId, sessionId)).FirstOrDefault(q => q.id == id);
    if (existing.id == null) {
      return false;
    }

    using var conn = Database.User(userId);
    using var command = conn.CreateCommand();
    command.CommandText = "UPDATE queue_item SET enc = $enc, updatedAt = $now WHERE id = $id AND sessionId = $sessionId";
    command.Parameters.AddWithValue("$id", id);
    command.Parameters.AddWithValue("$sessionId", sessionId);
    command.Parameters.AddWithValue("$enc", Crypto.SealJson(userId, $"queue:{id}", new Secret(text, existing.artifactIds)));
    command.Parameters.AddWithValue("$now", Database.Now());
    return await command.ExecuteNonQueryAsync() > 0;
  }

  public static async Task<bool> Delete(string userId, string sessionId, string id) {
    using var conn = Database.User(userId);
    using var command = conn.CreateCommand();
    command.CommandText = "DELETE FROM queue_item WHERE id = $id AND sessionId = $sessionId";
    command.Parameters.AddWithValue("$id", id);
    command.Parameters.AddWithValue("$sessionId", sessionId);
    return await command.ExecuteNonQueryAsync() > 0;
  }

  public static async Task Clear(string userId, string sessionId) {
    using var conn = Database.User(userId);
    using var command = conn.CreateCommand();
    command.CommandText = "DELETE FROM queue_item WHERE sessionId = $sessionId";
    command.Parameters.AddWithValue("$sessionId", sessionId);
    await command.ExecuteNonQueryAsync();
  }

  // ids not in the session are ignored; items missing from ids keep their relative order after the listed ones.
  public static async Task Reorder(string userId, string sessionId, string[] ids) {
    var current = await List(userId, sessionId);
    var order = ids.Where(id => current.Any(q => q.id == id))
      .Concat(current.Select(q => q.id).Where(id => !ids.Contains(id)))
      .ToArray();

    using var conn = Database.User(userId);
    using var tx = conn.BeginTransaction();
    for (var i = 0; i < order.Length; i++) {
      using var command = conn.CreateCommand();
      command.Transaction = tx;
      command.CommandText = "UPDATE queue_item SET pos = $pos WHERE id = $id AND sessionId = $sessionId";
      command.Parameters.AddWithValue("$id", order[i]);
      command.Parameters.AddWithValue("$sessionId", sessionId);
      command.Parameters.AddWithValue("$pos", i + 1);
      await command.ExecuteNonQueryAsync();
    }
    tx.Commit();
  }

  // Atomic take of the head, so two dispatch paths can never send the same item.
  public static async Task<QueueItem?> TakeFirst(string userId, string sessionId) {
    using var conn = Database.User(userId);
    using var command = conn.CreateCommand();
    command.CommandText = @"DELETE FROM queue_item
      WHERE id = (SELECT id FROM queue_item WHERE sessionId = $sessionId ORDER BY pos LIMIT 1)
      RETURNING id, sessionId, pos, enc, createdAt";
    command.Parameters.AddWithValue("$sessionId", sessionId);

    using var reader = await command.ExecuteReaderAsync();
    return reader.Read() ? Read(userId, reader) : null;
  }
}
