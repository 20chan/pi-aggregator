using System.Collections.Concurrent;
using System.Globalization;
using System.Text.RegularExpressions;
using Microsoft.Data.Sqlite;

namespace Aggregator;

public static partial class Database {
  static readonly ConcurrentDictionary<string, Lazy<bool>> migratedUsers = new();

  public static string RootPath => Path.Combine(Env.DB_DIR, "root.db");
  public static string UserPath(string userId) => Path.Combine(Env.DB_DIR, "users", $"{CheckId(userId)}.db");
  public static string ArtifactDir(string userId) => Path.Combine(Env.DB_DIR, "artifacts", CheckId(userId));

  public static void Init() {
    Directory.CreateDirectory(Path.Combine(Env.DB_DIR, "users"));
    Directory.CreateDirectory(Path.Combine(Env.DB_DIR, "artifacts"));
    using var conn = Open(RootPath);
    Migrations.Apply(conn, Migrations.Root);
  }

  // SQLite is synchronous underneath; connections are pooled, so open one per operation.
  public static SqliteConnection Root() => Open(RootPath);

  // User dbs migrate lazily on first open.
  public static SqliteConnection User(string userId) {
    var path = UserPath(userId);
    _ = migratedUsers.GetOrAdd(userId, _ => new Lazy<bool>(() => {
      using var conn = Open(path);
      Migrations.Apply(conn, Migrations.User);
      return true;
    })).Value;
    return Open(path);
  }

  public static string[] UserIds() => Directory.GetFiles(Path.Combine(Env.DB_DIR, "users"), "*.db")
    .Select(f => Path.GetFileNameWithoutExtension(f))
    .Where(id => IdPattern().IsMatch(id))
    .ToArray();

  // After a restart nothing is connected yet.
  public static async Task MarkAllSessionsOffline() {
    foreach (var userId in UserIds()) {
      await Session.MarkAllOffline(userId);
    }
  }

  public static void DeleteUserFiles(string userId) {
    migratedUsers.TryRemove(userId, out _);
    SqliteConnection.ClearAllPools();
    foreach (var suffix in new[] { "", "-wal", "-shm" }) {
      File.Delete(UserPath(userId) + suffix);
    }
    if (Directory.Exists(ArtifactDir(userId))) {
      Directory.Delete(ArtifactDir(userId), true);
    }
  }

  static SqliteConnection Open(string path) {
    var conn = new SqliteConnection(new SqliteConnectionStringBuilder {
      DataSource = path,
      Pooling = true,
      ForeignKeys = true,
      DefaultTimeout = 30,
    }.ToString());
    conn.Open();

    using var command = conn.CreateCommand();
    command.CommandText = "PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL;";
    command.ExecuteNonQuery();

    return conn;
  }

  // Ids become file names; never let anything but our own ids through.
  static string CheckId(string id) {
    if (!IdPattern().IsMatch(id)) {
      throw new ArgumentException($"invalid id: {id}");
    }
    return id;
  }

  [GeneratedRegex("^[0-9a-f]{32}$")]
  private static partial Regex IdPattern();

  public static string NewId() => Guid.CreateVersion7().ToString("N");

  // Timestamps are ISO-8601 UTC strings: they sort correctly in SQL and round-trip as UTC.
  public static string Now() => Time(DateTime.UtcNow);
  public static string Time(DateTime time) => time.ToUniversalTime().ToString("O");
  public static DateTime ReadTime(this SqliteDataReader reader, int ordinal) => DateTime.Parse(reader.GetString(ordinal), null, DateTimeStyles.RoundtripKind);
  public static DateTime? ReadTimeOrNull(this SqliteDataReader reader, int ordinal) => reader.IsDBNull(ordinal) ? null : reader.ReadTime(ordinal);
  public static string? GetStringOrNull(this SqliteDataReader reader, int ordinal) => reader.IsDBNull(ordinal) ? null : reader.GetString(ordinal);
}
