// Frostbox AI layer: one call shape for Grok, ChatGPT, Claude and Gemini.
// Every model id can be changed with an env var, so new releases need no code change.

export const PROVIDERS = {
  grok: { label: "Grok", keyVar: "XAI_API_KEY", modelVar: "GROK_MODEL", defaultModel: "grok-4.7" },
  gpt: { label: "ChatGPT", keyVar: "OPENAI_API_KEY", modelVar: "OPENAI_MODEL", defaultModel: "gpt-6.3-astra" },
  claude: { label: "Claude", keyVar: "ANTHROPIC_API_KEY", modelVar: "CLAUDE_MODEL", defaultModel: "claude-sonnet-5-6" },
  gemini: { label: "Gemini", keyVar: "GEMINI_API_KEY", modelVar: "GEMINI_MODEL", defaultModel: "gemini-3.8-flash" },
};

export const ALIASES = {
  grok: "grok", xai: "grok",
  gpt: "gpt", chatgpt: "gpt", openai: "gpt",
  claude: "claude", anthropic: "claude",
  gemini: "gemini", google: "gemini", bard: "gemini",
};

export function configured(env) {
  return Object.keys(PROVIDERS).filter((p) => env[PROVIDERS[p].keyVar]);
}

export function modelFor(env, provider) {
  const p = PROVIDERS[provider];
  return env[p.modelVar] || p.defaultModel;
}

// messages: [{ role: "user"|"assistant", text, images?: [{ mime, b64 }] }]
export async function ask(env, provider, { system, messages, maxTokens = 700 }, fetchImpl = fetch) {
  const p = PROVIDERS[provider];
  if (!p) throw new Error(`unknown provider ${provider}`);
  const key = env[p.keyVar];
  if (!key) throw new Error(`${p.label} has no key yet (secret ${p.keyVar})`);
  const model = modelFor(env, provider);
  const call = { grok: askOpenAICompatible, gpt: askOpenAIResponses, claude: askClaude, gemini: askGemini }[provider];
  return call({ key, model, system, messages, maxTokens, fetchImpl });
}

async function postJSON(fetchImpl, url, headers, body) {
  const res = await fetchImpl(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

// xAI speaks the OpenAI chat-completions format.
async function askOpenAICompatible({ key, model, system, messages, maxTokens, fetchImpl }) {
  const msgs = [];
  if (system) msgs.push({ role: "system", content: system });
  for (const m of messages) {
    if (m.images?.length && m.role === "user") {
      msgs.push({
        role: "user",
        content: [
          ...m.images.map((i) => ({ type: "image_url", image_url: { url: `data:${i.mime};base64,${i.b64}` } })),
          { type: "text", text: m.text || "What is in this picture?" },
        ],
      });
    } else msgs.push({ role: m.role, content: m.text });
  }
  const j = await postJSON(fetchImpl, "https://api.x.ai/v1/chat/completions",
    { authorization: `Bearer ${key}` }, { model, messages: msgs, max_tokens: maxTokens });
  return j.choices?.[0]?.message?.content?.trim() || "";
}

async function askOpenAIResponses({ key, model, system, messages, maxTokens, fetchImpl }) {
  const input = messages.map((m) => ({
    role: m.role,
    content: m.role === "assistant"
      ? [{ type: "output_text", text: m.text }]
      : [
          ...(m.images || []).map((i) => ({ type: "input_image", image_url: `data:${i.mime};base64,${i.b64}` })),
          { type: "input_text", text: m.text || "What is in this picture?" },
        ],
  }));
  const j = await postJSON(fetchImpl, "https://api.openai.com/v1/responses",
    { authorization: `Bearer ${key}` },
    { model, instructions: system, input, max_output_tokens: maxTokens });
  if (j.output_text) return j.output_text.trim();
  const parts = [];
  for (const o of j.output || []) for (const c of o.content || []) if (c.type === "output_text") parts.push(c.text);
  return parts.join("").trim();
}

async function askClaude({ key, model, system, messages, maxTokens, fetchImpl }) {
  const msgs = messages.map((m) => ({
    role: m.role,
    content: m.role === "user" && m.images?.length
      ? [
          ...m.images.map((i) => ({ type: "image", source: { type: "base64", media_type: i.mime, data: i.b64 } })),
          { type: "text", text: m.text || "What is in this picture?" },
        ]
      : m.text,
  }));
  const j = await postJSON(fetchImpl, "https://api.anthropic.com/v1/messages",
    { "x-api-key": key, "anthropic-version": "2023-06-01" },
    { model, system, messages: msgs, max_tokens: maxTokens });
  return (j.content || []).filter((c) => c.type === "text").map((c) => c.text).join("").trim();
}

async function askGemini({ key, model, system, messages, maxTokens, fetchImpl }) {
  const contents = messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [
      ...(m.images || []).map((i) => ({ inline_data: { mime_type: i.mime, data: i.b64 } })),
      { text: m.text || "What is in this picture?" },
    ],
  }));
  const body = { contents, generationConfig: { maxOutputTokens: maxTokens } };
  if (system) body.system_instruction = { parts: [{ text: system }] };
  const j = await postJSON(fetchImpl,
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    { "x-goog-api-key": key }, body);
  return (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("").trim();
}
