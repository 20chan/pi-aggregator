namespace Aggregator;

// Teammates a host owner shared the host with; level is Access.READ or Access.DRIVE.
public record struct HostAcl(string hostId, string userId, string name, string email, string level, DateTime createdAt) {
  public static async Task<string?> Level(string hostId, string userId) {
    using var conn = Database.Root();
    using var command = conn.CreateCommand();
    command.CommandText = "SELECT level FROM host_acl WHERE hostId = $hostId AND userId = $userId";
    command.Parameters.AddWithValue("$hostId", hostId);
    command.Parameters.AddWithValue("$userId", userId);
    return await command.ExecuteScalarAsync() as string;
  }

  public static async Task<HostAcl[]> List(string hostId) {
    using var conn = Database.Root();
    using var command = conn.CreateCommand();
    command.CommandText = @"SELECT a.hostId, a.userId, u.name, u.email, a.level, a.createdAt
      FROM host_acl a JOIN user u ON u.id = a.userId
      WHERE a.hostId = $hostId ORDER BY u.name";
    command.Parameters.AddWithValue("$hostId", hostId);

    using var reader = await command.ExecuteReaderAsync();
    var result = new List<HostAcl>();
    while (reader.Read()) {
      result.Add(new(reader.GetString(0), reader.GetString(1), reader.GetString(2), reader.GetString(3), reader.GetString(4), reader.ReadTime(5)));
    }
    return result.ToArray();
  }

  public static async Task Set(string hostId, string userId, string level) {
    using var conn = Database.Root();
    using var command = conn.CreateCommand();
    command.CommandText = @"INSERT INTO host_acl (hostId, userId, level, createdAt) VALUES ($hostId, $userId, $level, $now)
      ON CONFLICT (hostId, userId) DO UPDATE SET level = excluded.level";
    command.Parameters.AddWithValue("$hostId", hostId);
    command.Parameters.AddWithValue("$userId", userId);
    command.Parameters.AddWithValue("$level", level);
    command.Parameters.AddWithValue("$now", Database.Now());
    await command.ExecuteNonQueryAsync();
  }

  public static async Task<bool> Remove(string hostId, string userId) {
    using var conn = Database.Root();
    using var command = conn.CreateCommand();
    command.CommandText = "DELETE FROM host_acl WHERE hostId = $hostId AND userId = $userId";
    command.Parameters.AddWithValue("$hostId", hostId);
    command.Parameters.AddWithValue("$userId", userId);
    return await command.ExecuteNonQueryAsync() > 0;
  }
}
