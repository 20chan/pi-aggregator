import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';

// Loaded with -e in e2e runs: points pi at fake-llm.ts, and /asktest opens a dialog.
export default function (pi: ExtensionAPI) {
  pi.registerCommand('asktest', {
    handler: async (_args, ctx) => {
      const ok = await ctx.ui.confirm('Proceed?', 'from the e2e test');
      pi.sendMessage({
        customType: 'asktest',
        content: `answer: ${ok}`,
        display: true,
      });
    },
  });
  pi.registerProvider('fake', {
    baseUrl: `http://127.0.0.1:${process.env.FAKE_LLM_PORT ?? 5499}/v1`,
    apiKey: 'fake',
    api: 'openai-completions',
    models: [
      {
        id: 'echo',
        name: 'Echo',
        reasoning: false,
        input: ['text', 'image'],
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        contextWindow: 100_000,
        maxTokens: 4096,
      },
    ],
  });
}
