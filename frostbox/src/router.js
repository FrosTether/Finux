// Turns a text into a command for Frostbox. Pure functions, easy to test.
import { ALIASES } from "./ai.js";

// "grok what's up", "@gpt: hi", "Claude, hi" -> { kind: "ask", provider, text }
// "all hi"        -> ask every connected AI
// "use grok"      -> make Grok the default for this number
// "models" / "help", "reset"
export function parseCommand(raw) {
  const text = (raw || "").trim();
  const lower = text.toLowerCase();
  if (lower === "help" || lower === "models" || lower === "?") return { kind: "help" };
  if (lower === "reset" || lower === "forget") return { kind: "reset" };
  if (["stop", "start", "unstop", "unsubscribe", "cancel", "end", "quit"].includes(lower)) return { kind: "carrier" };
  const use = lower.match(/^(?:use|switch to|default)\s+@?([a-z]+)\s*$/);
  if (use && ALIASES[use[1]]) return { kind: "use", provider: ALIASES[use[1]] };
  const m = text.match(/^@?([A-Za-z]+)\s*[:,]?\s+([\s\S]*)$/) || text.match(/^@?([A-Za-z]+)\s*$/);
  if (m) {
    const word = m[1].toLowerCase();
    const rest = (m[2] || "").trim();
    if (word === "all" || word === "everyone") return { kind: "all", text: rest };
    if (ALIASES[word]) return { kind: "ask", provider: ALIASES[word], text: rest };
  }
  return { kind: "ask", provider: null, text };
}

export function normalizeNumber(n) {
  if (!n) return "";
  const d = String(n).replace(/[^\d+]/g, "");
  if (d.startsWith("+")) return d;
  if (d.length === 10) return `+1${d}`;
  if (d.length === 11 && d.startsWith("1")) return `+${d}`;
  return d;
}

export function ownerSet(env) {
  return new Set(String(env.OWNER_NUMBERS || "").split(",").map(normalizeNumber).filter(Boolean));
}

// Keep replies inside a sane MMS size and say when it was cut.
export function clip(s, max = 1500) {
  if (!s) return "";
  return s.length <= max ? s : `${s.slice(0, max - 20).trimEnd()}… (cut, ask "more")`;
}
