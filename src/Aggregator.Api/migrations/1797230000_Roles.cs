using System.Text;

namespace Aggregator;

public static partial class Migrations {
  static Migration ROOT_ROLES => new(1797230000, "Roles", (conn, tx) => {
    Exec(conn, tx, "ALTER TABLE user ADD COLUMN role TEXT NOT NULL DEFAULT 'member'");
    Exec(conn, tx, "ALTER TABLE user ADD COLUMN disabledAt TEXT NULL");
    // Installs from before roles: the first account is the one who set it up.
    Exec(conn, tx, "UPDATE user SET role = 'admin' WHERE id = (SELECT id FROM user ORDER BY createdAt LIMIT 1)");

    // Retention was per user, now one server-wide policy: keep the longest (forever if anyone had forever).
    using (var command = conn.CreateCommand()) {
      command.Transaction = tx;
      command.CommandText = @"SELECT CASE WHEN EXISTS (SELECT 1 FROM user WHERE retentionDays IS NULL) THEN NULL
        ELSE MAX(retentionDays) END FROM user";
      if (command.ExecuteScalar() is long days) {
        using var insert = conn.CreateCommand();
        insert.Transaction = tx;
        insert.CommandText = "INSERT INTO kv (key, value) VALUES ($key, $value)";
        insert.Parameters.AddWithValue("$key", RETENTION_KEY);
        insert.Parameters.AddWithValue("$value", Crypto.SealServer(RETENTION_KEY, Encoding.UTF8.GetBytes(days.ToString())));
        insert.ExecuteNonQuery();
      }
    }
    Exec(conn, tx, "ALTER TABLE user DROP COLUMN retentionDays");
  });

  public const string RETENTION_KEY = "retentionDays";
}
