using System.Text;

namespace Aggregator;

// `Aggregator.Api user set-password <username>`: creates the password user or resets its password.
// There is no sign-up page; whoever runs the server hands out accounts.
public static class UserCli {
  public static async Task<int> Run(string[] args) {
    if (args is not ["set-password", var username]) {
      Console.Error.WriteLine("usage: Aggregator.Api user set-password <username>   (password from the prompt or stdin)");
      return 2;
    }
    if (!Password.ValidUsername(username)) {
      Console.Error.WriteLine("username: 1-64 of a-z, 0-9, '.', '_', '-'");
      return 2;
    }

    if (Env.AUTH_USERNAME != null && Password.Sub(username) == Password.Sub(Env.AUTH_USERNAME)) {
      Console.Error.WriteLine($"{username}'s password is set by AUTH_PASSWORD; change it there and restart");
      return 1;
    }

    var password = ReadPassword("password: ");
    if (!Console.IsInputRedirected && ReadPassword("again: ") != password) {
      Console.Error.WriteLine("passwords differ");
      return 1;
    }
    if (Password.Problem(password) is { } problem) {
      Console.Error.WriteLine($"password: {problem}");
      return 1;
    }

    var existing = await User.GetWithPasswordHash(Password.Sub(username));
    var user = existing?.user ?? await User.Upsert(Password.Sub(username), "", username);
    await User.SetPasswordHash(user.id, Password.Hash(password));
    Console.Error.WriteLine(existing == null ? $"created {username}" : $"password reset for {username}");
    return 0;
  }

  static string ReadPassword(string prompt) {
    if (Console.IsInputRedirected) {
      return Console.ReadLine() ?? "";
    }

    Console.Error.Write(prompt);
    var password = new StringBuilder();
    while (Console.ReadKey(intercept: true) is var key && key.Key != ConsoleKey.Enter) {
      if (key.Key == ConsoleKey.Backspace) {
        password.Length = Math.Max(0, password.Length - 1);
      } else if (!char.IsControl(key.KeyChar)) {
        password.Append(key.KeyChar);
      }
    }
    Console.Error.WriteLine();
    return password.ToString();
  }
}
