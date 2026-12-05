import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { Mistral } from "@mistralai/mistralai";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PORT = Number(process.env.PORT ?? 3000);

interface ProviderDef {
  id: string;
  label: string;
  baseURL: string;
  defaultModel: string;
  prefer?: string[];
  keyUrl: string;
  freeInfo: string;
  sdk?: boolean;
}

const PROVIDERS: ProviderDef[] = [
  {
    id: "groq",
    label: "Groq",
    baseURL: "https://api.groq.com/openai/v1",
    defaultModel: "llama-3.3-70b-versatile",
    prefer: ["llama-3.3-70b", "gpt-oss-120b"],
    keyUrl: "https://console.groq.com/keys",
    freeInfo: "Free · ~1,000 req/day, 200K tokens/day per model",
  },
  {
    id: "gemini",
    label: "Google Gemini",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModel: "gemini-flash-latest",
    prefer: ["flash"],
    keyUrl: "https://aistudio.google.com/apikey",
    freeInfo: "Free tier · generous daily limits, no card needed",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    baseURL: "https://openrouter.ai/api/v1",
    defaultModel: "meta-llama/llama-3.3-70b-instruct:free",
    prefer: [":free"],
    keyUrl: "https://openrouter.ai/keys",
    freeInfo: "Free models available ($0 variants)",
  },
  {
    id: "cerebras",
    label: "Cerebras",
    baseURL: "https://api.cerebras.ai/v1",
    defaultModel: "gpt-oss-120b",
    prefer: ["gpt-oss-120b", "qwen"],
    keyUrl: "https://cloud.cerebras.ai",
    freeInfo: "Trial credits on signup (card required)",
  },
  {
    id: "nvidia",
    label: "NVIDIA NIM",
    baseURL: "https://integrate.api.nvidia.com/v1",
    defaultModel: "meta/llama-3.3-70b-instruct",
    prefer: ["llama-3.3-70b"],
    keyUrl: "https://build.nvidia.com",
    freeInfo: "Free prototyping endpoints (~40 RPM)",
  },
  {
    id: "cohere",
    label: "Cohere",
    baseURL: "https://api.cohere.ai/compatibility/v1",
    defaultModel: "command-r7b-12-2024",
    prefer: ["command"],
    keyUrl: "https://dashboard.cohere.com/api-keys",
    freeInfo: "Trial key · 1,000 calls/month, no card",
  },
  {
    id: "mistral",
    label: "Mistral AI",
    baseURL: "https://api.mistral.ai/v1",
    defaultModel: "mistral-small-latest",
    prefer: ["mistral-small"],
    keyUrl: "https://console.mistral.ai/api-keys",
    freeInfo: "Paid (billing setup required)",
    sdk: true,
  },
];

const connections = new Map<string, { apiKey: string; models: string[] }>();
const mistralClients = new Map<string, Mistral>();

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function pickDefault(models: string[], def: ProviderDef): string {
  for (const pref of def.prefer ?? []) {
    const hit = models.find((m) => m.toLowerCase().includes(pref.toLowerCase()));
    if (hit) return hit;
  }
  return def.defaultModel;
}

async function listModels(def: ProviderDef, apiKey: string): Promise<string[]> {
  const res = await fetch(`${def.baseURL}/models`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!res.ok) {
    const body = await res.text();
    throw Object.assign(new Error(`Key validation failed (${res.status})`), {
      status: res.status,
      body,
    });
  }
  const json: any = await res.json();
  const raw = Array.isArray(json?.data)
    ? json.data.map((m: any) => m.id)
    : Array.isArray(json?.models)
      ? json.models.map((m: any) => m.name ?? m.id)
      : [];
  return raw.filter((m: unknown): m is string => typeof m === "string");
}

app.get("/api/providers", (_req, res) => {
  res.json(
    PROVIDERS.map((def) => {
      const conn = connections.get(def.id);
      return {
        id: def.id,
        label: def.label,
        keyUrl: def.keyUrl,
        freeInfo: def.freeInfo,
        connected: !!conn,
        models: conn ? conn.models.slice(0, 40) : [],
        defaultModel: conn ? pickDefault(conn.models, def) : def.defaultModel,
      };
    }),
  );
});

app.post("/api/connect", async (req, res) => {
  const { provider, apiKey } = req.body ?? {};
  const def = PROVIDERS.find((p) => p.id === provider);
  if (!def) return res.status(400).json({ error: "Unknown provider" });
  if (typeof apiKey !== "string" || apiKey.trim().length < 8) {
    return res.status(400).json({ error: "Please paste a valid API key" });
  }

  const key = apiKey.trim();
  try {
    const models = await listModels(def, key);
    if (def.sdk) mistralClients.set(def.id, new Mistral({ apiKey: key }));
    connections.set(def.id, { apiKey: key, models });
    res.json({ ok: true, connected: def.id, models: models.slice(0, 40), defaultModel: pickDefault(models, def) });
  } catch (err: any) {
    const status = err?.status;
    if (status === 401) return res.status(400).json({ error: "Invalid API key — double-check it and try again" });
    if (status === 402 || status === 403)
      return res.status(400).json({ error: "Key valid but billing/plan blocks API access on this account" });
    if (status === 429) return res.status(400).json({ error: "Rate limited — try again in a moment" });
    console.error("Connect error:", err?.message ?? err);
    res.status(502).json({ error: "Could not reach the provider to validate the key" });
  }
});

app.post("/api/disconnect", (req, res) => {
  const { provider } = req.body ?? {};
  connections.delete(provider);
  mistralClients.delete(provider);
  res.json({ ok: true });
});

app.post("/api/chat", async (req, res) => {
  const { provider, model, messages } = req.body ?? {};
  const def = PROVIDERS.find((p) => p.id === provider);
  const conn = connections.get(provider);

  if (!def || !conn) return res.status(400).json({ error: "Connect an API provider first" });
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: "messages must be a non-empty array" });
  }

  const sanitized = messages
    .filter(
      (m: unknown): m is { role: "user" | "assistant"; content: string } =>
        typeof m === "object" &&
        m !== null &&
        ((m as any).role === "user" || (m as any).role === "assistant") &&
        typeof (m as any).content === "string",
    )
    .map((m) => ({ role: m.role, content: m.content.slice(0, 8000) }));

  if (sanitized.length === 0 || sanitized[sanitized.length - 1].role !== "user") {
    return res.status(400).json({ error: "conversation must end with a user message" });
  }

  try {
    let reply = "";

    if (def.sdk) {
      const client = mistralClients.get(def.id) ?? new Mistral({ apiKey: conn.apiKey });
      const result = await client.chat.complete({
        model: typeof model === "string" && model ? model : def.defaultModel,
        messages: sanitized,
      });
      const content = result.choices?.[0]?.message?.content;
      reply = typeof content === "string" ? content : "";
    } else {
      const r = await fetch(`${def.baseURL}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${conn.apiKey}`,
        },
        body: JSON.stringify({ model, messages: sanitized }),
      });
      const json: any = await r.json();
      if (!r.ok) {
        const msg = json?.error?.message ?? json?.message ?? `Provider error (${r.status})`;
        return res.status(r.status === 401 ? 400 : 502).json({ error: msg });
      }
      reply = typeof json?.choices?.[0]?.message?.content === "string" ? json.choices[0].message.content : "";
    }

    res.json({ reply, provider: def.id, model });
  } catch (err: any) {
    console.error("Chat error:", err?.message ?? err);
    res.status(502).json({ error: "Failed to get a response from the provider" });
  }
});

app.listen(PORT, () => {
  console.log(`Mistral Chat running at http://localhost:${PORT}`);
  console.log("API keys live in server memory only — they are never written to disk.");
});
