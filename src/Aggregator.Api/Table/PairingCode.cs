using System.Security.Cryptography;

namespace Aggregator;

public static class PairingCode {
  // No 0/O, 1/I/L: the code is read off a phone and typed into a terminal.
  const string ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  static readonly TimeSpan TTL = TimeSpan.FromMinutes(10);

  public static async Task<(string code, DateTime expiresAt)> Create(string userId) {
    var raw = RandomNumberGenerator.GetString(ALPHABET, 8);
    var expiresAt = DateTime.UtcNow + TTL;

    using var conn = Database.Root();
    using var command = conn.CreateCommand();
    command.CommandText = "INSERT INTO pairing_code (codeHash, userId, expiresAt) VALUES ($codeHash, $userId, $expiresAt)";
    command.Parameters.AddWithValue("$codeHash", Crypto.Hash(raw));
    command.Parameters.AddWithValue("$userId", userId);
    command.Parameters.AddWithValue("$expiresAt", Database.Time(expiresAt));
    await command.ExecuteNonQueryAsync();

    return ($"{raw[..4]}-{raw[4..]}", expiresAt);
  }

  // Single use: returns the owner once, then null.
  public static async Task<string?> Consume(string code) {
    var raw = Normalize(code);
    if (raw.Length != 8) {
      return null;
    }

    using var conn = Database.Root();
    using var command = conn.CreateCommand();
    command.CommandText = @"UPDATE pairing_code SET usedAt = $now
      WHERE codeHash = $codeHash AND usedAt IS NULL AND expiresAt > $now
      RETURNING userId";
    command.Parameters.AddWithValue("$codeHash", Crypto.Hash(raw));
    command.Parameters.AddWithValue("$now", Database.Now());
    return await command.ExecuteScalarAsync() as string;
  }

  public static async Task DeleteExpired() {
    using var conn = Database.Root();
    using var command = conn.CreateCommand();
    command.CommandText = "DELETE FROM pairing_code WHERE expiresAt < $now";
    command.Parameters.AddWithValue("$now", Database.Now());
    await command.ExecuteNonQueryAsync();
  }

  public static string Normalize(string code) => new(code.ToUpperInvariant().Where(c => ALPHABET.Contains(c)).ToArray());
}
