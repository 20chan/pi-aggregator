import { createServer, type Server } from 'node:http';

/**
 * Minimal OpenAI-compatible chat completions stream. Replies "echo: <last user text>" in small
 * chunks with `delayMs` between them, so tests can observe a busy agent.
 */
export function startFakeLlm(port: number, delayMs = 100): Promise<Server> {
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) {
      body += chunk;
    }
    if (!req.url?.endsWith('/chat/completions')) {
      res.writeHead(404).end();
      return;
    }
    const request = JSON.parse(body) as {
      messages: { role: string; content: unknown }[];
    };
    const last = [...request.messages].reverse().find((m) => m.role === 'user');
    const text =
      typeof last?.content === 'string'
        ? last.content
        : ((last?.content as { type: string; text?: string }[]) ?? [])
            .map((c) => (c.type === 'text' ? c.text : `[${c.type}]`))
            .join(' ');
    const reply = `echo: ${text}`;

    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    const send = (data: unknown) =>
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    const id = `chatcmpl-${Date.now()}`;
    const chunks = reply.match(/.{1,6}/gs) ?? [''];
    for (const piece of chunks) {
      send({
        id,
        object: 'chat.completion.chunk',
        model: 'echo',
        choices: [{ index: 0, delta: { content: piece } }],
      });
      await new Promise((r) => setTimeout(r, delayMs));
    }
    send({
      id,
      object: 'chat.completion.chunk',
      model: 'echo',
      choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
    });
    send({
      id,
      object: 'chat.completion.chunk',
      model: 'echo',
      choices: [],
      usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
    });
    res.write('data: [DONE]\n\n');
    res.end();
  });
  return new Promise((resolve) => server.listen(port, () => resolve(server)));
}
