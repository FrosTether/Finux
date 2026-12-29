# Frostbox

Frostbox is the front end for your Inkbox phone relay. It runs as a Cloudflare Worker.

- **Texts:** a text from your own cell goes to Grok, ChatGPT, Claude or Gemini, and the answer comes back by text.
- **Picture messages:** pictures go to the AI's vision. Voice notes use Inkbox's transcription.
- **Calls:** call the number and talk it through (Inkbox Voice AI answers). When you hang up, Frostbox composes what you described and texts it to you.
- **Web page:** sign in at the Worker's URL to see AIs, try a question, send a text and see recent conversations.

Only numbers in `OWNER_NUMBERS` get AI answers. Texts from anyone else stay in Inkbox untouched.

## Texting it

| Text | What happens |
| --- | --- |
| `grok …`, `gpt …`, `claude …`, `gemini …` | Ask that AI |
| `all …` | Ask every AI you have a key for |
| `use grok` | Make that AI your default |
| `reset` | Clear the conversation memory |
| `help` | List what's on |

Model ids default to `grok-4.7`, `gpt-6.3-astra`, `claude-sonnet-5-6` and `gemini-3.8-flash`. Change any with the `GROK_MODEL`, `OPENAI_MODEL`, `CLAUDE_MODEL` or `GEMINI_MODEL` variables.

## Set up

1. `npx wrangler kv namespace create FROSTBOX`, paste the id into `wrangler.toml`, and put your cell in `OWNER_NUMBERS`.
2. `npx wrangler deploy`
3. Add the AI keys you have: `npx wrangler secret put XAI_API_KEY` (and `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`), plus `FROSTBOX_ADMIN_TOKEN` for the web page.
4. `npm i @inkbox/sdk && read -s INKBOX_API_KEY && export INKBOX_API_KEY && node scripts/setup.mjs https://frostbox.<you>.workers.dev`
5. In the Inkbox console, set the number's incoming calls to Voice AI so calls get answered and transcribed.
6. Text `START` once from your cell (US numbers need that opt-in), then text `help`.

## Training data (off by default)

Set `TRAINING_OPT_IN = "true"` and bind an R2 bucket as `TRAINING` to keep your own texts and call transcripts as JSONL for Frozen AI / FrozenGPT. Only the owner's own exchanges are kept, never texts from other people.

## Tests

`npm test`
