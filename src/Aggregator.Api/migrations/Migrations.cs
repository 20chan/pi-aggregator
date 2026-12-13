using Microsoft.Data.Sqlite;

namespace Aggregator;

public record Migration(long id, string name, Action<SqliteConnection, SqliteTransaction> up);

public static partial class Migrations {
  public static void Apply(SqliteConnection conn, Migration[] migrations) {
    using (var command = conn.CreateCommand()) {
      command.CommandText = "CREATE TABLE IF NOT EXISTS migration (id INTEGER PRIMARY KEY, name TEXT NOT NULL, appliedAt TEXT NOT NULL)";
      command.ExecuteNonQuery();
    }

    var applied = new HashSet<long>();
    using (var command = conn.CreateCommand()) {
      command.CommandText = "SELECT id FROM migration";
      using var reader = command.ExecuteReader();
      while (reader.Read()) {
        applied.Add(reader.GetInt64(0));
      }
    }

    foreach (var migration in migrations.OrderBy(m => m.id)) {
      if (applied.Contains(migration.id)) {
        continue;
      }

      using var tx = conn.BeginTransaction();
      migration.up(conn, tx);

      using var command = conn.CreateCommand();
      command.Transaction = tx;
      command.CommandText = "INSERT INTO migration (id, name, appliedAt) VALUES ($id, $name, $appliedAt)";
      command.Parameters.AddWithValue("$id", migration.id);
      command.Parameters.AddWithValue("$name", migration.name);
      command.Parameters.AddWithValue("$appliedAt", Database.Now());
      command.ExecuteNonQuery();

      tx.Commit();
    }
  }

  static void Exec(SqliteConnection conn, SqliteTransaction tx, string sql) {
    using var command = conn.CreateCommand();
    command.Transaction = tx;
    command.CommandText = sql;
    command.ExecuteNonQuery();
  }
}
