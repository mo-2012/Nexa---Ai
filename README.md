# NEXA AI on GitHub Pages + Supabase

NEXA AI is a static multi-model workspace backed by Supabase PostgreSQL, Auth, Storage, and Edge Functions.

## 1. Database (Supabase > SQL Editor)
1. Open `schema.sql`, replace `you@example.com` with YOUR email (this email becomes the owner), run it once.
2. After the base schema exists, run `supabase/upgrade_existing.sql` to apply the complete migration chain in order, including the image-credit and Cloudflare-generation migrations. It is an upgrade script, not a replacement for `schema.sql`; it is designed for repeat runs. Do not also run the individual files in `supabase/migrations/`.
3. Test the bundle against a staging clone and back up the production database before any production change. This assistant has created the file but has not applied it.
4. For an existing database, check whether `public.nexa_image_credit_ledger` exists. If it does, apply only `supabase/migrations/20261207_cloudflare_image_generation.sql`. If it does not, first apply `supabase/migrations/20261207_image_credits.sql`, then apply `supabase/migrations/20261207_cloudflare_image_generation.sql`. Do not rerun `schema.sql`. A fresh database should use the complete `supabase/upgrade_existing.sql` bundle after `schema.sql`.

## 2. AI function (Supabase > Edge Functions)
1. Deploy the repository-root `index.ts` as `nexa-chat`.
2. To support NEXA API-key-only requests, turn "Verify JWT" OFF only after deploying and staging-testing this version. The function verifies Supabase session tokens with `auth.getUser`, or verifies a hashed NEXA key, its expiry/revocation state, permissions, rate limit, and owning NEXA profile before any operation. If the setting remains ON, external API-key-only requests will be rejected by the gateway; do not document or expose API keys as working in that configuration.
3. Edge Functions > Secrets, add: `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` (and optionally `FALLBACK_BASE_URL`, `FALLBACK_API_KEY`, `FALLBACK_MODEL`, `AI_MAX_TOKENS`). Output defaults to 4,096 tokens per provider response (up to 8,192 when configured); code mode automatically requests up to two continuations if the provider reports that an answer hit its output limit.
   Add `ALLOWED_ORIGIN=https://nexa-ai.ilogia-eg.com` (for local testing, include additional origins as a comma-separated list).
   Add `AI_MODELS` as a comma-separated model allowlist when more than one model should be selectable.
   Add `BRAVE_SEARCH_API_KEY` only if live web research should be enabled.
   For image generation, add `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`. Create a Cloudflare Workers AI token scoped to Workers AI Read and Edit; never put it in `config.js` or frontend code. `CLOUDFLARE_IMAGE_MODEL` is optional and defaults to `@cf/black-forest-labs/flux-1-schnell`. The account ID, token, and selected model are read only by the Supabase Edge Function. See Cloudflare's [REST API setup](https://developers.cloudflare.com/workers-ai/get-started/rest-api/) and [FLUX.1 Schnell model docs](https://developers.cloudflare.com/workers-ai/models/flux-1-schnell/).
   API keys have a database-enforced default rate limit of 5 requests per minute (the user limit is 10/minute); `NEXA_KEY_MINUTE_LIMIT` can lower that limit or raise it up to the user cap. Optional upload quotas default to 100 files and 100 MiB per account, with a daily limit of 25 files and 50 MiB; set `NEXA_FILE_MAX_COUNT` and `NEXA_FILE_MAX_BYTES` to lower the account-wide limits.
   Use NEW keys: any previously shared Gemini/Groq/provider key or database credential must be rotated before deployment.
   To try OpenRouter, set `AI_BASE_URL=https://openrouter.ai/api/v1`, `AI_API_KEY` to a key created in OpenRouter, and `AI_MODEL` to an available model ID. Some models are offered on a free tier (often marked `:free`), but availability, quotas, and terms can change; free access is not guaranteed permanently. Never put this key in `config.js` or frontend code.

### Developer API

With gateway JWT verification disabled as described above, send the public Supabase `apikey` and the private NEXA key separately. Never put the NEXA key in browser code or logs.

```sh
curl -N https://<project-ref>.supabase.co/functions/v1/nexa-chat \
  -H "apikey: <supabase-publishable-key>" \
  -H "x-nexa-key: <nexa-api-key>" \
  -H "Content-Type: application/json" \
  -H "Accept: text/event-stream" \
  --data '{"action":"chat","content":"Hello"}'
```

The API key is limited to chat and uses the same user/site quotas plus its own rate limit.

## 3. Auth (Supabase > Authentication)
- URL Configuration: Site URL `https://nexa-ai.ilogia-eg.com`, add the same to Redirect URLs.
- Providers > Email: for the simplest flow turn "Confirm email" off; otherwise members confirm by email first.

## 4. Site
1. Put the Supabase project URL and publishable/anon key in `config.js` (Project Settings > API Keys).
2. Push all files in this folder to the GitHub repo root. Settings > Pages > deploy from branch, custom domain `nexa-ai.ilogia-eg.com`, enable Enforce HTTPS.
3. DNS at your domain provider: CNAME `nexa-ai` -> `<your-github-username>.github.io`.
4. Create your owner login in Supabase > Authentication > Users > Add user (your owner email, a strong password, tick Auto Confirm). Then sign in on the site.

## Included capabilities

- Streaming chat, stop, retry, regeneration, model selection, provider fallback, research and code modes. Code mode automatically continues responses that hit the provider output limit, within a bounded number of continuation requests.
- Private file uploads with per-user Storage paths, text/HTML/JSON/CSV/Markdown extraction, PDF and DOCX extraction. Uploaded images are stored but are not analyzed by the current chat engine.
- Uploads are sent through the Edge Function, validated against file signatures, and limited to 20 MiB per file; direct authenticated Storage writes/deletes are disabled by the P0 migration.
- XLSX spreadsheet extraction, private storage, and optional live Brave web research with source links and explicit unavailable/no-results states.
- Projects, editable memory, custom instructions, prompt library, and temporary chats. Temporary chats are stored, included in exports, hidden from normal history, deletable from the workspace, and cannot be shared. Deleting a temporary chat also deletes its attached uploads; deleting a regular chat preserves uploads in the user's file library.
- Public conversation sharing, JSON export, hands-free voice conversation with spoken AI replies, selectable browser voices with natural-voice auto-selection, and developer API keys. Voice features depend on browser speech API support and microphone permission; production voice input requires a secure HTTPS origin. NEXA stores recognized speech as chat text, not raw microphone audio; the browser's speech service may process audio under its own terms. Available voice quality depends on the voices installed by the user's browser or operating system.
- Specialist chat agents: general, research analyst, coding assistant, tutor, and writing assistant. Agents do not execute external actions; they must describe the proposed action and wait for user approval.
- OpenAI-compatible provider configuration, including OpenRouter. Provider secrets remain in Supabase Edge Function secrets.
- Row Level Security for user-owned data and private Storage.
- Responsive mobile navigation and installable PWA metadata. On phones, the primary navigation is a safe-area-aware bottom bar.
- Cloudflare Workers AI image generation through the authenticated Supabase Edge Function, with a server-backed allowance of 10 free image credits per UTC month. Credits are reserved atomically and refunded on generation failure; stale reservations are reconciled on the next generation request. Unused free credits expire at the UTC month boundary.

### Image Studio, credits, and subscriptions

Image Studio uses Cloudflare Workers AI's `@cf/black-forest-labs/flux-1-schnell` through the existing Supabase Edge Function. Configure the Cloudflare secrets and apply the new migration before deploying the function; otherwise the UI remains disabled. The model ID can be changed with `CLOUDFLARE_IMAGE_MODEL`. The server validates prompts, rejects common explicit-content terms, reserves one monthly credit before calling Cloudflare, and refunds failed requests within the active credit month. Stale reservations are reconciled on the next generation request. Images are returned to the browser for download and are not uploaded or saved in NEXA's database. Image prompts are sent to Cloudflare for inference.

The monthly free credit account is created lazily by the authenticated `nexa_image_credit_state()` RPC. Balances and ledger rows are private, protected by RLS, and cannot be written directly by browser users. The RPC resets the free balance to 10 at the start of each UTC month; unused free credits expire. The migration does not configure paid plans or accept payments.

Plus/Pro cards are non-purchasable previews. No payment provider, checkout, or subscription renewal is configured, and no card details or payments are collected. Test Cloudflare generation, credit reservation/refund, and downloads in a staging Supabase project before production. Never put provider or payment secrets in frontend files.

## Production checks

- Run `supabase/upgrade_existing.sql` in a staging project before production.
- Never enable public access to the `nexa-files` Storage bucket.
- Rotate provider keys, the publishable key, and any credentials previously shared outside Supabase.
- Test account deletion with a disposable member account.
- Account deletion removes the member's NEXA data, files, and API keys while preserving the Supabase Auth identity for other apps that share the project. Test deletion with a disposable member account.
- Test owner/member access, RLS, rate limits, CORS, streaming, fallback, uploads, and public share expiry.
- Apply the latest upgrade migration in staging and verify the image credit RPC, monthly expiry behavior, and owner/member isolation. Image generation and subscriptions remain disabled pending provider and payment configuration.
- In staging, apply `supabase/upgrade_existing.sql`, set the Cloudflare secrets, deploy the current `index.ts`, then deploy/test the frontend. For an existing database that already ran the previous bundle, apply only `supabase/migrations/20261207_cloudflare_image_generation.sql` before deploying the function. Repeat in production after the staging flow passes.
- `nexa_expire_usage_reservations()` expires stale usage rows whenever a new reservation is made. For cleanup during idle periods, schedule this function with Supabase Cron/pg_cron after confirming that extension is available in staging.
- `nexa_delete_expired_shares()` removes expired share rows; schedule it with Supabase Cron/pg_cron only after testing the function in staging.
- For Agents/OpenRouter, deploy the current `index.ts` and frontend. No database migration is required for the built-in agent choices.
