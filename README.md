# NEXA AI on GitHub Pages + Supabase

NEXA AI is a static multi-model workspace backed by Supabase PostgreSQL, Auth, Storage, and Edge Functions.

## 1. Database (Supabase > SQL Editor)
1. Open `schema.sql`, replace `you@example.com` with YOUR email (this email becomes the owner), run it once.
2. Run `supabase/migrations/20261205_security_foundation.sql` after the base schema.
3. Run `supabase/migrations/20261205_nexa_evolution.sql` after the security migration.
4. Run `supabase/migrations/20261205_file_upload_registration.sql` after the evolution migration.

## 2. AI function (Supabase > Edge Functions)
1. Create function `nexa-chat`, paste the repository-root `index.ts`, keep "Verify JWT" ON, deploy.
2. Edge Functions > Secrets, add: `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` (and optionally `FALLBACK_BASE_URL`, `FALLBACK_API_KEY`, `FALLBACK_MODEL`, `AI_MAX_TOKENS`).
   Add `ALLOWED_ORIGIN=https://nexa-ai.ilogia-eg.com` (for local testing, include additional origins as a comma-separated list).
   Add `AI_MODELS` as a comma-separated model allowlist when more than one model should be selectable.
   Add `BRAVE_SEARCH_API_KEY` only if live web research should be enabled.
   Use NEW keys: any previously shared Gemini/Groq/provider key or database credential must be rotated before deployment.
   To try OpenRouter, set `AI_BASE_URL=https://openrouter.ai/api/v1`, `AI_API_KEY` to a key created in OpenRouter, and `AI_MODEL` to an available model ID. Some models are offered on a free tier (often marked `:free`), but availability, quotas, and terms can change; free access is not guaranteed permanently. Never put this key in `config.js` or frontend code.

## 3. Auth (Supabase > Authentication)
- URL Configuration: Site URL `https://nexa-ai.ilogia-eg.com`, add the same to Redirect URLs.
- Providers > Email: for the simplest flow turn "Confirm email" off; otherwise members confirm by email first.

## 4. Site
1. Put the Supabase project URL and publishable/anon key in `config.js` (Project Settings > API Keys).
2. Push all files in this folder to the GitHub repo root. Settings > Pages > deploy from branch, custom domain `nexa-ai.ilogia-eg.com`, enable Enforce HTTPS.
3. DNS at your domain provider: CNAME `nexa-ai` -> `<your-github-username>.github.io`.
4. Create your owner login in Supabase > Authentication > Users > Add user (your owner email, a strong password, tick Auto Confirm). Then sign in on the site.

## Included capabilities

- Streaming chat, stop, retry, regeneration, model selection, provider fallback, research and code modes.
- Private file uploads with per-user Storage paths, text/HTML/JSON/CSV/Markdown extraction, PDF and DOCX extraction.
- XLSX spreadsheet extraction, file previews, private storage, and optional live Brave web research.
- Projects, memory, custom instructions, prompt library, and temporary chat.
- Public conversation sharing, JSON export, voice input in supported browsers, and developer API keys.
- Specialist chat agents: general, research analyst, coding assistant, tutor, and writing assistant. Agents do not execute external actions; they must describe the proposed action and wait for user approval.
- OpenAI-compatible provider configuration, including OpenRouter. Provider secrets remain in Supabase Edge Function secrets.
- Row Level Security for user-owned data and private Storage.

## Production checks

- Run all SQL migrations in a staging project before production.
- Never enable public access to the `nexa-files` Storage bucket.
- Rotate provider keys, the publishable key, and any credentials previously shared outside Supabase.
- Test account deletion with a disposable member account.
- Test owner/member access, RLS, rate limits, CORS, streaming, fallback, uploads, and public share expiry.
- For uploads, deploy the current `index.ts` Edge Function and apply `20261205_file_upload_registration.sql`; file metadata is registered server-side after private Storage verifies the user's object.
- For Agents/OpenRouter, deploy the current `index.ts` and frontend. No database migration is required for the built-in agent choices.
