namespace Aggregator;

public static partial class Migrations {
  // A property, not a field: static field init order across partial files is undefined.
  static Migration ROOT_PUSH => new(1797180500, "Push", (conn, tx) => {
    // Server secrets (e.g. the VAPID key), each sealed with the master key.
    Exec(conn, tx, @"CREATE TABLE kv (
      key TEXT PRIMARY KEY,
      value BLOB NOT NULL
    )");
    Exec(conn, tx, @"CREATE TABLE push_subscription (
      endpoint TEXT PRIMARY KEY,
      userId TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      createdAt TEXT NOT NULL
    )");
    Exec(conn, tx, "CREATE INDEX push_user ON push_subscription (userId)");
  });
}
