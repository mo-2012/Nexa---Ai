# NEXA AI on GitHub Pages + Supabase

## 1. Database (Supabase > SQL Editor)
1. Open `supabase/schema.sql`, replace `you@example.com` with YOUR email (this email becomes the owner), run it.

## 2. AI function (Supabase > Edge Functions)
1. Create function `nexa-chat`, paste `supabase/functions/nexa-chat/index.ts`, keep "Verify JWT" ON, deploy.
2. Edge Functions > Secrets, add: `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` (and optionally `FALLBACK_BASE_URL`, `FALLBACK_API_KEY`, `FALLBACK_MODEL`, `AI_MAX_TOKENS`).
   Use NEW keys: the old Gemini/Groq/database keys were shared in a chat and must be rotated.

## 3. Auth (Supabase > Authentication)
- URL Configuration: Site URL `https://nexa-ai.ilogia-eg.com`, add the same to Redirect URLs.
- Providers > Email: for the simplest flow turn "Confirm email" off; otherwise members confirm by email first.

## 4. Site
1. Put your publishable/anon key in `assets/config.js` (Project Settings > API Keys).
2. Push all files in this folder to the GitHub repo root. Settings > Pages > deploy from branch, custom domain `nexa-ai.ilogia-eg.com`, enable Enforce HTTPS.
3. DNS at your domain provider: CNAME `nexa-ai` -> `<your-github-username>.github.io`.
4. Create your owner login in Supabase > Authentication > Users > Add user (your owner email, a strong password, tick Auto Confirm). Then sign in on the site.
