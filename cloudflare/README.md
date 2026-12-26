# UniSchedule AI ranking Worker

This Worker exposes exactly one operation: ranking already validated course-selection scenarios. It does not expose a chat endpoint and never returns the provider API key to the browser.

## Deploy

1. Install Wrangler and authenticate with your Cloudflare account.
2. From this directory, set the provider secrets:

```bash
npx wrangler secret put AI_PROVIDER_BASE_URL
npx wrangler secret put AI_PROVIDER_API_KEY
npx wrangler secret put AI_PROVIDER_MODEL
```

Examples for an OpenAI-compatible provider:

- Base URL: `https://router.bynara.id/v1`
- API key: your provider key
- Model: `glm-5.3-flash-free`

3. Deploy:

```bash
npx wrangler deploy
```

4. Set `VITE_AI_RANKING_ENDPOINT` in the web build environment to the deployed URL ending in `/rank`. For GitHub Actions, add it as a repository variable or environment variable, not as a provider secret. The URL is public by design; the provider key remains a Worker secret.

## Privacy and scope

The browser sends only scenario IDs, course names/codes, credits, and preferred-course flags. Student identifiers, grades, raw reports, and academic history are not sent. The Worker accepts only POST `/rank`, validates the scenario payload, and calls the configured OpenAI-compatible Chat Completions endpoint.

The endpoint is intentionally public and unauthenticated for the current project requirement. Anyone who discovers its URL can request scenario ranking and consume the configured provider quota. It cannot be used as a general chat proxy or to select an arbitrary upstream URL.
