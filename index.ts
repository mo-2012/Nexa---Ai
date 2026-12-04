// NEXA AI chat endpoint (Supabase Edge Function). Secrets: AI_BASE_URL, AI_API_KEY, AI_MODEL, optional AI_MAX_TOKENS,
// FALLBACK_BASE_URL, FALLBACK_API_KEY, FALLBACK_MODEL, ALLOWED_ORIGIN. Deploy with "verify JWT" on.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const err = (code: string, s: number, message = "", extra: Record<string, unknown> = {}) => json({ error: { code, message }, ...extra }, s);
const SYSTEM = "You are NEXA AI, a helpful assistant. Answer in the language the user writes in. Say so when you do not know something. Never invent sources.";
const env = (k: string) => Deno.env.get(k) ?? "";
const host = (u: string) => { try { return new URL(u).host; } catch { return "unknown"; } };

function providers() {
  const max = Number(env("AI_MAX_TOKENS")) || 1500;
  return [
    { base_url: env("AI_BASE_URL"), api_key: env("AI_API_KEY"), model: env("AI_MODEL"), max_tokens: max },
    { base_url: env("FALLBACK_BASE_URL"), api_key: env("FALLBACK_API_KEY"), model: env("FALLBACK_MODEL"), max_tokens: max },
  ].filter((p) => p.base_url && p.api_key && p.model);
}

async function chat(p: ReturnType<typeof providers>[number], messages: unknown[]) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 40000);
  try {
    const r = await fetch(p.base_url.replace(/\/$/, "") + "/chat/completions", {
      method: "POST", signal: ctl.signal,
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + p.api_key },
      body: JSON.stringify({ model: p.model, messages, max_tokens: p.max_tokens }),
    });
    if (!r.ok) throw { status: r.status, message: (await r.text()).slice(0, 300) };
    const j = await r.json();
    const text = j.choices?.[0]?.message?.content;
    if (!text) throw { status: 502, message: "Empty reply from provider" };
    return { content: String(text), model: p.model, input: j.usage?.prompt_tokens ?? null, output: j.usage?.completion_tokens ?? null };
  } catch (e) {
    if ((e as { name?: string })?.name === "AbortError") throw { status: 0, message: "Timeout" };
    if ((e as { status?: number })?.status !== undefined) throw e;
    throw { status: 0, message: String((e as Error)?.message ?? e) };
  } finally { clearTimeout(timer); }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return err("method_not_allowed", 405);
  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer /i, "");
  const { data: { user } } = await db.auth.getUser(token);
  if (!user) return err("unauthenticated", 401);
  const { data: profile } = await db.from("nexa_profiles").select("role").eq("id", user.id).maybeSingle();
  if (!profile) return err("unauthenticated", 401);
  const owner = profile.role === "owner";
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { return err("bad_json", 400); }
  const provs = providers();

  if (b.action === "status") {
    if (!owner) return err("forbidden", 403);
    return json({ configured: provs.length > 0, model: provs[0]?.model ?? "", host: provs[0] ? host(provs[0].base_url) : "", fallback: provs[1] ? { model: provs[1].model, base_url: provs[1].base_url } : null });
  }

  if (!provs.length) return err("no_provider", 503);
  const retry = !!b.retry, regen = !!b.regenerate;
  const text = typeof b.content === "string" ? b.content.trim() : "";
  if (!retry && !regen && (!text || text.length > 8000)) return err("invalid_message", 422);

  const { data: s } = await db.from("nexa_settings").select("user_daily_limit,daily_request_limit").eq("id", 1).single();
  const dayStart = new Date(); dayStart.setUTCHours(0, 0, 0, 0);
  const used = async (uid?: string) => {
    let q = db.from("nexa_usage").select("id", { count: "exact", head: true }).gte("created_at", dayStart.toISOString());
    if (uid) q = q.eq("user_id", uid).eq("status", "ok");
    return (await q).count ?? 0;
  };
  const minute = await db.from("nexa_usage").select("id", { count: "exact", head: true }).eq("user_id", user.id).gte("created_at", new Date(Date.now() - 60000).toISOString());
  if ((minute.count ?? 0) >= 10) return err("rate_limited", 429);
  if (!owner && (await used(user.id)) >= (s?.user_daily_limit ?? 20)) return err("user_limit", 429);

  let cid = Number(b.conversation_id) || 0;
  if (cid) {
    const { data: c } = await db.from("nexa_conversations").select("id").eq("id", cid).eq("user_id", user.id).maybeSingle();
    if (!c) return err("not_found", 404);
  }
  let replaceId: number | null = null;
  if (retry || regen) {
    const { data: last } = cid ? await db.from("nexa_messages").select("id,role").eq("conversation_id", cid).order("id", { ascending: false }).limit(1).maybeSingle() : { data: null };
    if (last?.role !== (regen ? "assistant" : "user")) return err("nothing_to_retry", 409);
    if (regen) replaceId = last.id;
  } else {
    if (!cid) {
      const { data: c, error } = await db.from("nexa_conversations").insert({ user_id: user.id, title: text.replace(/\s+/g, " ").slice(0, 60) }).select("id").single();
      if (error) return err("server_error", 500, owner ? error.message : "");
      cid = c.id;
    }
    await db.from("nexa_messages").insert({ conversation_id: cid, role: "user", content: text });
  }
  await db.from("nexa_conversations").update({ updated_at: new Date().toISOString() }).eq("id", cid);

  let hq = db.from("nexa_messages").select("role,content").eq("conversation_id", cid).order("id", { ascending: false }).limit(20);
  if (replaceId) hq = hq.lt("id", replaceId);
  const { data: rows } = await hq;
  const messages = [{ role: "system", content: SYSTEM }, ...(rows ?? []).reverse()];

  const errors: string[] = [];
  let result: Awaited<ReturnType<typeof chat>> | null = null;
  for (const p of provs) {
    if ((await used()) >= (s?.daily_request_limit ?? 100)) { errors.push("Daily request limit reached."); break; }
    try {
      result = await chat(p, messages);
      await db.from("nexa_usage").insert({ user_id: user.id, provider: host(p.base_url), model: p.model, input_tokens: result.input, output_tokens: result.output, status: "ok" });
      break;
    } catch (e) {
      const m = String((e as { message?: string }).message ?? e).split(p.api_key).join("[key]").slice(0, 300);
      await db.from("nexa_usage").insert({ user_id: user.id, provider: host(p.base_url), model: p.model, status: "error", error: m });
      errors.push(`${host(p.base_url)}: ${m}`);
      const st = (e as { status?: number }).status ?? 0;
      if (st !== 0 && st !== 429 && st < 500) break;
    }
  }
  if (!result) return err(owner ? "provider_error" : "busy", 502, owner ? errors.join(" | ") : "", { conversation_id: cid });
  await db.from("nexa_messages").insert({ conversation_id: cid, role: "assistant", content: result.content, model: result.model });
  if (replaceId) await db.from("nexa_messages").delete().eq("id", replaceId).eq("conversation_id", cid);
  return json({ conversation_id: cid });
});
