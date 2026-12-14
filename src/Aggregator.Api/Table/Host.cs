using Microsoft.Data.Sqlite;

namespace Aggregator;

public record struct Host(
  string id,
  string userId,
  string name,
  DateTime? lastSeenAt,
  DateTime? revokedAt,
  DateTime createdAt
) {
  const string COLUMNS = "id, userId, name, lastSeenAt, revokedAt, createdAt";

  static Host Read(SqliteDataReader reader) => new(
    reader.GetString(0),
    reader.GetString(1),
    reader.GetString(2),
    reader.ReadTimeOrNull(3),
    reader.ReadTimeOrNull(4),
    reader.ReadTime(5)
  );

  public static async Task<(Host host, string token)> Create(string userId, string name) {
    var token = Crypto.NewToken();

    using var conn = Database.Root();
    using var command = conn.CreateCommand();
    command.CommandText = $@"INSERT INTO host (id, userId, name, tokenHash, createdAt)
      VALUES ($id, $userId, $name, $tokenHash, $createdAt)
      RETURNING {COLUMNS}";
    command.Parameters.AddWithValue("$id", Database.NewId());
    command.Parameters.AddWithValue("$userId", userId);
    command.Parameters.AddWithValue("$name", name);
    command.Parameters.AddWithValue("$tokenHash", Crypto.Hash(token));
    command.Parameters.AddWithValue("$createdAt", Database.Now());

    using var reader = await command.ExecuteReaderAsync();
    reader.Read();
    return (Read(reader), token);
  }

  public static async Task<Host?> GetByToken(string token) {
    using var conn = Database.Root();
    using var command = conn.CreateCommand();
    command.CommandText = $@"SELECT {COLUMNS} FROM host WHERE tokenHash = $tokenHash AND revokedAt IS NULL
      AND userId IN (SELECT id FROM user WHERE disabledAt IS NULL)";
    command.Parameters.AddWithValue("$tokenHash", Crypto.Hash(token));

    using var reader = await command.ExecuteReaderAsync();
    return reader.Read() ? Read(reader) : null;
  }

  public static async Task<Host?> Get(string id) {
    using var conn = Database.Root();
    using var command = conn.CreateCommand();
    command.CommandText = $"SELECT {COLUMNS} FROM host WHERE id = $id";
    command.Parameters.AddWithValue("$id", id);

    using var reader = await command.ExecuteReaderAsync();
    return reader.Read() ? Read(reader) : null;
  }

  public static async Task<Host[]> List(string userId) {
    using var conn = Database.Root();
    using var command = conn.CreateCommand();
    command.CommandText = $"SELECT {COLUMNS} FROM host WHERE userId = $userId ORDER BY createdAt";
    command.Parameters.AddWithValue("$userId", userId);

    using var reader = await command.ExecuteReaderAsync();
    var result = new List<Host>();
    while (reader.Read()) {
      result.Add(Read(reader));
    }
    return result.ToArray();
  }

  // Own hosts and hosts shared with the user, with the user's access level.
  public static async Task<(Host host, string level)[]> ListVisible(string userId) {
    using var conn = Database.Root();
    using var command = conn.CreateCommand();
    command.CommandText = $@"SELECT {COLUMNS}, 'owner' FROM host WHERE userId = $userId
      UNION ALL
      SELECT h.id, h.userId, h.name, h.lastSeenAt, h.revokedAt, h.createdAt, a.level
      FROM host h JOIN host_acl a ON a.hostId = h.id
      WHERE a.userId = $userId AND h.revokedAt IS NULL
      ORDER BY createdAt";
    command.Parameters.AddWithValue("$userId", userId);

    using var reader = await command.ExecuteReaderAsync();
    var result = new List<(Host, string)>();
    while (reader.Read()) {
      result.Add((Read(reader), reader.GetString(6)));
    }
    return result.ToArray();
  }

  public static async Task<bool> Rename(string userId, string id, string name) {
    using var conn = Database.Root();
    using var command = conn.CreateCommand();
    command.CommandText = "UPDATE host SET name = $name WHERE id = $id AND userId = $userId";
    command.Parameters.AddWithValue("$id", id);
    command.Parameters.AddWithValue("$userId", userId);
    command.Parameters.AddWithValue("$name", name);
    return await command.ExecuteNonQueryAsync() > 0;
  }

  // The row stays so its mirrored sessions keep a name; only the token dies.
  public static async Task<bool> Revoke(string userId, string id) {
    using var conn = Database.Root();
    using var command = conn.CreateCommand();
    command.CommandText = "UPDATE host SET tokenHash = NULL, revokedAt = $now WHERE id = $id AND userId = $userId AND revokedAt IS NULL";
    command.Parameters.AddWithValue("$id", id);
    command.Parameters.AddWithValue("$userId", userId);
    command.Parameters.AddWithValue("$now", Database.Now());
    return await command.ExecuteNonQueryAsync() > 0;
  }

  public static async Task Touch(string id) {
    using var conn = Database.Root();
    using var command = conn.CreateCommand();
    command.CommandText = "UPDATE host SET lastSeenAt = $now WHERE id = $id";
    command.Parameters.AddWithValue("$id", id);
    command.Parameters.AddWithValue("$now", Database.Now());
    await command.ExecuteNonQueryAsync();
  }
}
