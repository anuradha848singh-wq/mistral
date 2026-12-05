import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { Mistral } from "@mistralai/mistralai";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PORT = Number(process.env.PORT ?? 3000);
const MODEL = "mistral-small-latest";

const apiKey = process.env.MISTRAL_API_KEY;
if (!apiKey) {
  console.error("MISTRAL_API_KEY is not set. Run: export MISTRAL_API_KEY=your-key");
  process.exit(1);
}

const client = new Mistral({ apiKey });

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.post("/api/chat", async (req, res) => {
  const messages = req.body?.messages;
  if (!Array.isArray(messages)) {
    return res.status(400).json({ error: "messages must be an array" });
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
    const result = await client.chat.complete({
      model: MODEL,
      messages: sanitized,
    });

    const content = result.choices?.[0]?.message?.content;
    const reply = typeof content === "string" ? content : "";
    res.json({ reply });
  } catch (err: any) {
    console.error("Mistral API error:", err?.message ?? err);
    res.status(502).json({ error: "Failed to get a response from Mistral" });
  }
});

app.listen(PORT, () => {
  console.log(`Mistral chat running at http://localhost:${PORT}`);
});
