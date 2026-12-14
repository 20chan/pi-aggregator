namespace Aggregator;

public static partial class Migrations {
  // Prompts now go into pi's own queue (shared with the terminal); the server-side queue is gone.
  static Migration USER_DROP_QUEUE => new(1797200000, "DropQueue", (conn, tx) => {
    Exec(conn, tx, "DROP TABLE IF EXISTS queue_item");
  });
}
