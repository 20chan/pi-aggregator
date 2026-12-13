using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Aggregator;

// Images and files of a session. Bytes live encrypted in db/artifacts/{userId}/{id}; the row is metadata.
// id = HMAC(DEK, sessionId | bytes): dedupes within a session and leaks no plain content hash.
public record struct Artifact(string id, string sessionId, string mime, long size, string? name, byte[] data) {
  record Secret(string? name);

  public static async Task<string> Save(string userId, string sessionId, byte[] data, string mime, string? name) {
    var id = Crypto.Mac(userId, [.. Encoding.UTF8.GetBytes(sessionId + "|"), .. data]);
    var path = FilePath(userId, id);
    if (!File.Exists(path)) {
      Directory.CreateDirectory(Path.GetDirectoryName(path)!);
      var tmp = $"{path}.{Guid.NewGuid():N}.tmp";
      await File.WriteAllBytesAsync(tmp, Crypto.Seal(userId, $"artifact:{id}", data));
      File.Move(tmp, path, true);
    }

    using var conn = Database.User(userId);
    using var command = conn.CreateCommand();
    command.CommandText = @"INSERT OR IGNORE INTO artifact (id, sessionId, mime, size, enc, createdAt)
      VALUES ($id, $sessionId, $mime, $size, $enc, $now)";
    command.Parameters.AddWithValue("$id", id);
    command.Parameters.AddWithValue("$sessionId", sessionId);
    command.Parameters.AddWithValue("$mime", mime);
    command.Parameters.AddWithValue("$size", data.Length);
    command.Parameters.AddWithValue("$enc", Crypto.SealJson(userId, $"artifact-meta:{id}", new Secret(name)));
    command.Parameters.AddWithValue("$now", Database.Now());
    await command.ExecuteNonQueryAsync();
    return id;
  }

  public static async Task<Artifact?> Read(string userId, string id) {
    if (!IsId(id)) {
      return null;
    }

    using var conn = Database.User(userId);
    using var command = conn.CreateCommand();
    command.CommandText = "SELECT sessionId, mime, size, enc FROM artifact WHERE id = $id";
    command.Parameters.AddWithValue("$id", id);

    using var reader = await command.ExecuteReaderAsync();
    if (!reader.Read()) {
      return null;
    }
    var path = FilePath(userId, id);
    if (!File.Exists(path)) {
      return null;
    }
    var secret = Crypto.OpenJson<Secret>(userId, $"artifact-meta:{id}", (byte[])reader[3]);
    var data = Crypto.Open(userId, $"artifact:{id}", await File.ReadAllBytesAsync(path));
    return new(id, reader.GetString(0), reader.GetString(1), reader.GetInt64(2), secret.name, data);
  }

  public record Info(string id, string mime, long size, string? name, DateTime createdAt);

  public static async Task<Info[]> List(string userId, string sessionId) {
    using var conn = Database.User(userId);
    using var command = conn.CreateCommand();
    command.CommandText = "SELECT id, mime, size, enc, createdAt FROM artifact WHERE sessionId = $sessionId ORDER BY createdAt DESC";
    command.Parameters.AddWithValue("$sessionId", sessionId);

    using var reader = await command.ExecuteReaderAsync();
    var result = new List<Info>();
    while (reader.Read()) {
      var id = reader.GetString(0);
      var secret = Crypto.OpenJson<Secret>(userId, $"artifact-meta:{id}", (byte[])reader[3]);
      result.Add(new(id, reader.GetString(1), reader.GetInt64(2), secret.name, reader.ReadTime(4)));
    }
    return result.ToArray();
  }

  public static void DeleteFiles(string userId, IEnumerable<string> ids) {
    foreach (var id in ids.Where(IsId)) {
      File.Delete(FilePath(userId, id));
    }
  }

  // Inline base64 image blocks become { type: "image", mimeType, artifactId } so entries stay small.
  public static async Task<JsonElement> ExtractImages(string userId, string sessionId, JsonElement entry) {
    var raw = entry.GetRawText();
    if (!raw.Contains("\"image\"")) {
      return entry;
    }
    var node = JsonNode.Parse(raw)!;
    if (!await Replace(userId, sessionId, node)) {
      return entry;
    }
    return JsonSerializer.SerializeToElement(node);
  }

  static async Task<bool> Replace(string userId, string sessionId, JsonNode? node) {
    var changed = false;
    switch (node) {
      case JsonObject obj:
        if (obj["type"]?.GetValueKind() == JsonValueKind.String && (string?)obj["type"] == "image"
          && obj["data"]?.GetValueKind() == JsonValueKind.String && ((string?)obj["data"])!.Length > 0) {
          var mime = (string?)obj["mimeType"] ?? "application/octet-stream";
          byte[] bytes;
          try {
            bytes = Convert.FromBase64String((string)obj["data"]!);
          } catch (FormatException) {
            return false;
          }
          obj["artifactId"] = await Save(userId, sessionId, bytes, mime, null);
          obj.Remove("data");
          return true;
        }
        foreach (var (_, child) in obj.ToArray()) {
          changed |= await Replace(userId, sessionId, child);
        }
        break;
      case JsonArray array:
        foreach (var child in array.ToArray()) {
          changed |= await Replace(userId, sessionId, child);
        }
        break;
    }
    return changed;
  }

  static string FilePath(string userId, string id) => Path.Combine(Database.ArtifactDir(userId), id[..2], id);

  static bool IsId(string id) => id.Length == 64 && id.All(Uri.IsHexDigit);
}
