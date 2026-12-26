# UniSchedule — Cloudflare Worker

This Worker serves the built React application and exposes the fixed AI ranking endpoint at `POST /rank`.

## Architecture

- The React app is built into the repository-root `dist/` directory.
- The Worker serves those static assets and handles `/rank`.
- Web clients use the same-origin `/rank` route. Electron builds use `VITE_AI_RANKING_ENDPOINT`.
- Provider URL, API key, and model are configured only as Worker secrets. They are never sent to clients.
- The browser sends only IDs and course code/name/credits/preference flags for scenarios already validated locally. Raw HTML reports, student identifiers, grades, academic history, and student gender are not sent.
- The endpoint is not a general chat proxy and does not accept a client-selected provider, model, or upstream URL.

## 1. First deployment

You can deploy from the repository root:

```powershell
npx wrangler login
npm ci
npm run build
npx wrangler deploy --config cloudflare/wrangler.toml
```

The first deployment creates the Worker named `unischedule` and prints its `workers.dev` URL.

## 2. Configure provider secrets

After the first deployment, configure these three secrets. You can use the Cloudflare dashboard under **Workers & Pages → unischedule → Settings → Variables and Secrets → Add → Secret**, or run these commands from the repository root:

```powershell
npx wrangler secret put AI_PROVIDER_BASE_URL --config cloudflare/wrangler.toml
npx wrangler secret put AI_PROVIDER_API_KEY --config cloudflare/wrangler.toml
npx wrangler secret put AI_PROVIDER_MODEL --config cloudflare/wrangler.toml
```

For an OpenAI-compatible provider, the base URL should be the API root (for example, `https://api.example.com/v1`); the Worker appends `/chat/completions`. Enter the API key and the one fixed model name when prompted. Never put secret values in Git, `wrangler.toml`, GitHub variables, or frontend environment files.

## 3. Local development

Create a local-only `cloudflare/.dev.vars` file (ignored by Git) with:

```dotenv
AI_PROVIDER_BASE_URL="https://api.example.com/v1"
AI_PROVIDER_API_KEY="replace-with-your-key"
AI_PROVIDER_MODEL="your-fixed-model"
```

Then run:

```powershell
npm ci
npm run build
npm run worker:dev
```

Wrangler serves the application and the `/rank` endpoint locally.

## 4. Configure GitHub Actions for automatic deployment

In Cloudflare, create an API token using the **Edit Cloudflare Workers** template and restrict it to the account that owns this Worker. Copy your Cloudflare Account ID from the dashboard. The token must be stored only in GitHub; never paste it into source code or chat.

In GitHub, open **Settings → Secrets and variables → Actions** for this repository:

- Add secret `CLOUDFLARE_API_TOKEN` with the Cloudflare API token.
- Add variable `CLOUDFLARE_ACCOUNT_ID` with the account ID.
- Add variable `AI_RANKING_ENDPOINT` with the complete Worker URL ending in `/rank`, for example `https://unischedule.<your-workers-subdomain>.workers.dev/rank`.

After these are configured, pushes to `main` build and deploy the app and Worker. The same endpoint variable is embedded in Windows desktop builds. Web builds on the Worker domain can use the same-origin `/rank` route even before this variable is configured.

## 5. Protect the public endpoint

The endpoint URL is public and must be treated as discoverable. A URL embedded in a desktop or web client is not an authentication secret. Before sharing the app publicly, create a Cloudflare WAF rate-limiting rule for `/rank` (start with a conservative per-IP limit such as 10 requests per minute and tune it after observing legitimate use), enable bot protections if available, and monitor Worker analytics/provider usage. Add stronger user authentication or per-user quotas before offering unrestricted public access.

The Worker enforces POST-only routing, a 24 KB request limit, at most 20 scenarios and 30 courses per scenario, unique scenario IDs, HTTPS upstream URLs, and a fixed server-side provider configuration. These validations reduce misuse but do not replace edge rate limiting or authentication.

## Privacy

The academic rules and scenario generation remain local. The Worker receives only candidate scenarios for ranking. It never receives the raw report 110/271/272 HTML, student identity, grades, academic history, or gender. If the ranking service is unavailable, the app keeps the deterministic scenario order.
