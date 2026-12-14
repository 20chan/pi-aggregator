namespace Aggregator;

public static class Kv {
  public static async Task<byte[]?> Get(string key) {
    using var conn = Database.Root();
    using var command = conn.CreateCommand();
    command.CommandText = "SELECT value FROM kv WHERE key = $key";
    command.Parameters.AddWithValue("$key", key);
    return await command.ExecuteScalarAsync() is byte[] blob ? Crypto.OpenServer(key, blob) : null;
  }

  public static async Task Set(string key, byte[]? value) {
    using var conn = Database.Root();
    using var command = conn.CreateCommand();
    command.CommandText = value == null
      ? "DELETE FROM kv WHERE key = $key"
      : "INSERT INTO kv (key, value) VALUES ($key, $value) ON CONFLICT (key) DO UPDATE SET value = excluded.value";
    command.Parameters.AddWithValue("$key", key);
    if (value != null) {
      command.Parameters.AddWithValue("$value", Crypto.SealServer(key, value));
    }
    await command.ExecuteNonQueryAsync();
  }

  // First writer wins, so concurrent starts agree on one value.
  public static async Task<byte[]> GetOrAdd(string key, Func<byte[]> create) {
    using (var conn = Database.Root())
    using (var command = conn.CreateCommand()) {
      command.CommandText = "INSERT OR IGNORE INTO kv (key, value) VALUES ($key, $value)";
      command.Parameters.AddWithValue("$key", key);
      command.Parameters.AddWithValue("$value", Crypto.SealServer(key, create()));
      await command.ExecuteNonQueryAsync();
    }
    return (await Get(key))!;
  }
}
