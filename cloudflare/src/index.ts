export interface Env {
  AI_PROVIDER_BASE_URL: string;
  AI_PROVIDER_API_KEY: string;
  AI_PROVIDER_MODEL: string;
  ASSETS: { fetch(request: Request): Promise<Response> };
}

type ScenarioInput = {
  id?: string;
  credits?: number;
  courses?: Array<{ code?: string; name?: string; credits?: number; preferred?: boolean }>;
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

async function rank(request: Request, env: Env): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);
  if (!env.AI_PROVIDER_BASE_URL || !env.AI_PROVIDER_API_KEY || !env.AI_PROVIDER_MODEL) {
    return json({ success: false, error: "AI service is not configured" }, 503);
  }

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 24000) return json({ success: false, error: "Request is too large" }, 413);
  const raw = await request.text();
  if (raw.length > 24000) return json({ success: false, error: "Request is too large" }, 413);

  let input: { scenarios?: ScenarioInput[] };
  try {
    input = JSON.parse(raw);
  } catch {
    return json({ success: false, error: "Invalid JSON" }, 400);
  }

  if (!Array.isArray(input.scenarios) || input.scenarios.length < 1 || input.scenarios.length > 20) {
    return json({ success: false, error: "Invalid scenarios list" }, 400);
  }

  const scenarios = input.scenarios.map((item, index) => ({
    id: String(item?.id ?? index).slice(0, 20),
    credits: Math.max(0, Math.min(60, Number(item?.credits) || 0)),
    courses: Array.isArray(item?.courses) ? item.courses.slice(0, 30).map(course => ({
      code: String(course?.code ?? "").slice(0, 40),
      name: String(course?.name ?? "").slice(0, 100),
      credits: Math.max(0, Math.min(10, Number(course?.credits) || 0)),
      preferred: Boolean(course?.preferred),
    })) : [],
  }));
  const allowedIds = new Set(scenarios.map(item => item.id));
  if (allowedIds.size !== scenarios.length) return json({ success: false, error: "Scenario IDs must be unique" }, 400);
  if (scenarios.some(item => item.courses.length === 0)) return json({ success: false, error: "Every scenario must contain courses" }, 400);

  let providerUrl: URL;
  try {
    const base = env.AI_PROVIDER_BASE_URL.trim().replace(/\/+$/, "");
    providerUrl = new URL(base + "/chat/completions");
    if (providerUrl.protocol !== "https:") throw new Error("HTTPS required");
  } catch {
    return json({ success: false, error: "Configured AI provider URL is invalid" }, 500);
  }

  try {
    const response = await fetch(providerUrl.toString(), {
      method: "POST",
      headers: {
        Authorization: "Bearer " + env.AI_PROVIDER_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: env.AI_PROVIDER_MODEL,
        temperature: 0.1,
        max_tokens: 1200,
        messages: [
          {
            role: "system",
            content: 'You rank already validated university course schedules. Do not add, remove, or alter courses. Return only JSON: {"rankedScenarioIds":["id1","id2"]}. Prefer balanced credit totals, preferred courses, and sensible course variety. Never invent IDs.',
          },
          { role: "user", content: JSON.stringify(scenarios) },
        ],
      }),
    });
    if (!response.ok) return json({ success: false, error: "AI provider request failed", upstreamStatus: response.status }, 502);
    const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== "string") return json({ success: false, error: "AI provider returned an unreadable response" }, 502);
    const cleaned = content.replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
    const parsed = JSON.parse(cleaned) as { rankedScenarioIds?: unknown };
    const rankedScenarioIds = Array.isArray(parsed.rankedScenarioIds)
      ? [...new Set(parsed.rankedScenarioIds.map(String).filter(id => allowedIds.has(id)))]
      : [];
    return json({ success: true, rankedScenarioIds });
  } catch {
    return json({ success: false, error: "AI ranking request failed" }, 502);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/rank") return rank(request, env);
    return env.ASSETS.fetch(request);
  },
};
