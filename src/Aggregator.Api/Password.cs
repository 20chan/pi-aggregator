using System.Security.Cryptography;

namespace Aggregator;

// Stored as "pbkdf2-sha256$<iterations>$<salt>$<hash>" (base64), so the cost can be raised later.
public static class Password {
  const int ITERATIONS = 600_000;
  public const int MIN_LENGTH = 8;
  // PBKDF2 cost does not grow with length, but there is no reason to accept megabytes.
  public const int MAX_LENGTH = 1024;

  // Verified against when the user does not exist, so a wrong username takes as long as a wrong password.
  static readonly Lazy<string> DUMMY = new(() => Hash(Convert.ToBase64String(RandomNumberGenerator.GetBytes(16))));

  public static string Hash(string password) {
    var salt = RandomNumberGenerator.GetBytes(16);
    var hash = Rfc2898DeriveBytes.Pbkdf2(password, salt, ITERATIONS, HashAlgorithmName.SHA256, 32);
    return $"pbkdf2-sha256${ITERATIONS}${Convert.ToBase64String(salt)}${Convert.ToBase64String(hash)}";
  }

  public static bool Verify(string password, string? stored) {
    var parts = (stored ?? DUMMY.Value).Split('$');
    if (parts is not ["pbkdf2-sha256", var iterations, var salt, var hash] || !int.TryParse(iterations, out var n)) {
      return false;
    }

    var expected = Convert.FromBase64String(hash);
    var actual = Rfc2898DeriveBytes.Pbkdf2(password, Convert.FromBase64String(salt), n, HashAlgorithmName.SHA256, expected.Length);
    return CryptographicOperations.FixedTimeEquals(actual, expected) && stored != null;
  }

  public static string? Problem(string password) =>
    password.Length < MIN_LENGTH ? $"at least {MIN_LENGTH} characters"
    : password.Length > MAX_LENGTH ? $"at most {MAX_LENGTH} characters"
    : null;

  public static string Sub(string username) => $"password:{username.ToLowerInvariant()}";

  public static bool ValidUsername(string username) =>
    username.Length is > 0 and <= 64 && username.All(c => char.IsAsciiLetterOrDigit(c) || c is '.' or '_' or '-');
}
