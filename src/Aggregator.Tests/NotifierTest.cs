using System.Text.Json;
using Aggregator.Plugins;
using Xunit;

namespace Aggregator.Tests;

public class NotifierTest {
  static JsonElement Message(string json) => JsonDocument.Parse(json).RootElement;

  [Fact]
  public void ReplyTextJoinsTextBlocksOnly() {
    var m = Message("""{"role":"assistant","content":[{"type":"thinking","thinking":"hmm"},{"type":"text","text":"Done.\n\nAll  tests pass."},{"type":"toolCall","id":"x","name":"bash","arguments":{}}]}""");
    Assert.Equal("Done. All tests pass.", Notifier.ReplyText(m));
  }

  [Fact]
  public void ReplyTextIgnoresOtherRolesAndEmptyReplies() {
    Assert.Null(Notifier.ReplyText(Message("""{"role":"user","content":[{"type":"text","text":"hi"}]}""")));
    Assert.Null(Notifier.ReplyText(Message("""{"role":"assistant","content":[{"type":"toolCall","id":"x","name":"bash","arguments":{}}]}""")));
  }
}
