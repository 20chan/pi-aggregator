namespace Aggregator;

public static partial class Migrations {
  // The name a machine paired with. A rename on the web changes `name` only, so pairing the same
  // machine again still finds its host.
  static Migration ROOT_HOST_MACHINE => new(1797250000, "HostMachine", (conn, tx) => {
    Exec(conn, tx, "ALTER TABLE host ADD COLUMN machine TEXT");
    Exec(conn, tx, "UPDATE host SET machine = name");
  });
}
