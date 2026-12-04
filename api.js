"use strict";
// Replaces the old PHP backend: same api(action, body, query) shape, backed by Supabase.
const SB = window.supabase.createClient(NEXA_CONFIG.url, NEXA_CONFIG.anonKey, {auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: false}});
const fail = (code, message) => { throw {code, message}; };
function mapErr(e) {
  if (e && e.code && !e.status && !e.name) return e;
  const m = String((e && e.message) || "");
  if (/registration_closed/.test(m)) return {code: "registration_closed"};
  if (/forbidden/.test(m)) return {code: "forbidden"};
  if (/Invalid login credentials/i.test(m)) return {code: "bad_credentials"};
  if (/already (been )?registered/i.test(m)) return {code: "email_taken"};
  if (/password/i.test(m) && /(least|weak|short)/i.test(m)) return {code: "weak_password"};
  if (/rate limit|too many/i.test(m) || (e && e.status === 429)) return {code: "rate_limited"};
  if (/not confirmed/i.test(m)) return {code: "email_unconfirmed"};
  if (/Failed to fetch|NetworkError/i.test(m)) return {code: "network"};
  return {code: "generic", message: m};
}
const ok = (r) => { if (r.error) throw mapErr(r.error); return r.data; };
const session = async () => (await SB.auth.getSession()).data.session;
let provCache = null;

async function ensureProfile(name) {
  const r = await SB.rpc("nexa_ensure_profile", {p_name: name || ""});
  if (r.error) { await SB.auth.signOut(); throw mapErr(r.error); }
  return r.data;
}
async function verifyPassword(pw) {
  const s = await session();
  const r = await SB.auth.signInWithPassword({email: s.user.email, password: pw});
  if (r.error) throw {code: "bad_credentials"};
}
function checkPw(pw) { if (pw.length < 10 || pw.length > 72) fail("weak_password"); }

async function api(action, body = {}, query = "") {
  const q = new URLSearchParams(query);
  try {
    switch (action) {
      case "state": {
        const pub = (await SB.rpc("nexa_public_state")).data || {};
        const out = {user: null, csrf: "", registration: !!pub.registration, version: NEXA_CONFIG.version};
        const s = await session();
        if (!s) return out;
        let prof = (await SB.from("nexa_profiles").select("id,name,role").eq("id", s.user.id).maybeSingle()).data;
        if (!prof) { try { prof = await ensureProfile(s.user.user_metadata?.name); } catch { return out; } }
        const st = ok(await SB.rpc("nexa_stats")), owner = prof.role === "owner";
        out.user = {id: prof.id, email: s.user.email, name: prof.name, role: prof.role};
        out.stats = st;
        out.provider = {configured: true, daily_limit: st.user_daily_limit};
        if (owner) {
          if (!provCache) { try { provCache = (await SB.functions.invoke("nexa-chat", {body: {action: "status"}})).data || {}; } catch { provCache = {}; } }
          out.provider = {configured: !!provCache.configured, model: provCache.model || "", host: provCache.host || "", daily_limit: st.daily_request_limit, fallback: provCache.fallback || null};
          out.site = {allow_registration: st.allow_registration, user_daily_limit: st.user_daily_limit, daily_request_limit: st.daily_request_limit, members: st.members};
        }
        return out;
      }
      case "login": {
        ok(await SB.auth.signInWithPassword({email: String(body.email || "").trim(), password: String(body.password || "")}));
        await ensureProfile(""); return {ok: true};
      }
      case "register": {
        if (body.accept !== "yes") fail("must_accept");
        checkPw(String(body.password || ""));
        const pub = (await SB.rpc("nexa_public_state")).data || {};
        if (!pub.registration) fail("registration_closed");
        const name = String(body.name || "").trim();
        if (!name || name.length > 100) fail("invalid_name");
        const d = ok(await SB.auth.signUp({email: String(body.email || "").trim(), password: body.password, options: {data: {name}, emailRedirectTo: location.origin + "/"}}));
        if (!d.session) fail("confirm_email");
        await ensureProfile(name); return {ok: true};
      }
      case "logout": provCache = null; await SB.auth.signOut(); return {ok: true};
      case "conversations": {
        const term = q.get("q") || "", cols = "id,title,updated_at";
        if (!term) return {items: ok(await SB.from("nexa_conversations").select(cols).order("updated_at", {ascending: false}).limit(100))};
        const like = "%" + term.replace(/[\\%_]/g, c => "\\" + c) + "%";
        const byTitle = ok(await SB.from("nexa_conversations").select(cols).ilike("title", like).limit(100));
        const hit = ok(await SB.from("nexa_messages").select("conversation_id").ilike("content", like).limit(200));
        const ids = [...new Set(hit.map(h => h.conversation_id))];
        const byBody = ids.length ? ok(await SB.from("nexa_conversations").select(cols).in("id", ids)) : [];
        const map = new Map([...byTitle, ...byBody].map(c => [c.id, c]));
        return {items: [...map.values()].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 100)};
      }
      case "messages": return {items: ok(await SB.from("nexa_messages").select("id,role,content,model,created_at").eq("conversation_id", Number(q.get("id"))).order("id"))};
      case "send": {
        const r = await SB.functions.invoke("nexa-chat", {body});
        if (!r.error) return r.data;
        let data = null;
        try { data = await r.error.context.json(); } catch {}
        throw {code: data?.error?.code || "generic", message: data?.error?.message, data};
      }
      case "rename_conversation": {
        const title = String(body.title || "").replace(/\s+/g, " ").trim();
        if (!title || title.length > 200) fail("invalid_title");
        ok(await SB.from("nexa_conversations").update({title}).eq("id", body.id)); return {ok: true};
      }
      case "delete_conversation": ok(await SB.from("nexa_conversations").delete().eq("id", body.id)); return {ok: true};
      case "update_profile": {
        const name = String(body.name || "").replace(/\s+/g, " ").trim();
        if (!name || name.length > 100) fail("invalid_name");
        const s = await session(); ok(await SB.from("nexa_profiles").update({name}).eq("id", s.user.id)); return {ok: true};
      }
      case "change_password": {
        checkPw(String(body.new || "")); await verifyPassword(String(body.current || ""));
        ok(await SB.auth.updateUser({password: body.new})); return {ok: true};
      }
      case "save_site":
        ok(await SB.rpc("nexa_save_settings", {p_allow: body.allow_registration === "yes", p_user: Number(body.user_daily_limit), p_site: Number(body.daily_request_limit)})); return {ok: true};
      case "delete_account":
        await verifyPassword(String(body.current || ""));
        ok(await SB.rpc("nexa_delete_account")); await SB.auth.signOut(); return {ok: true};
      default: fail("unknown_action");
    }
  } catch (e) { throw mapErr(e); }
}

async function exportData() {
  const s = await session();
  const convs = ok(await SB.from("nexa_conversations").select("id,title,created_at").order("id"));
  for (const c of convs) c.messages = ok(await SB.from("nexa_messages").select("role,content,model,created_at").eq("conversation_id", c.id).order("id"));
  const blob = new Blob([JSON.stringify({exported_at: new Date().toISOString(), user: {email: s.user.email}, conversations: convs}, null, 2)], {type: "application/json"});
  const a = Object.assign(document.createElement("a"), {href: URL.createObjectURL(blob), download: "nexa-export.json"});
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
