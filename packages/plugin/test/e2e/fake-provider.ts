import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';

// Loaded with -e in e2e runs: points pi at fake-llm.ts.
export default function (pi: ExtensionAPI) {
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
