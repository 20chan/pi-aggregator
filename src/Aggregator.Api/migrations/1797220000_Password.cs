namespace Aggregator;

public static partial class Migrations {
  static Migration ROOT_PASSWORD => new(1797220000, "Password", (conn, tx) => {
    Exec(conn, tx, "ALTER TABLE user ADD COLUMN passwordHash TEXT");
  });
}
