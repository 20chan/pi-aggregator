namespace Aggregator;

public static partial class Migrations {
  // Hidden from the lists; the title is kept for the unhide list (on-disk sessions have no mirror).
  static Migration USER_HIDDEN_SESSIONS => new(1797240000, "HiddenSessions", (conn, tx) => {
    Exec(conn, tx, @"CREATE TABLE hidden_session (
      id TEXT PRIMARY KEY,
      hostId TEXT NOT NULL,
      title TEXT NULL,
      hiddenAt TEXT NOT NULL
    )");
  });
}
