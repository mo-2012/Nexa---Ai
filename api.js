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

async function sha256Text(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}
function randomToken(prefix = "nexa") {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return prefix + "_" + [...bytes].map(b => b.toString(16).padStart(2, "0")).join("");
}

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

async function streamChat(body) {
  let s = await session();
  if (!s) throw {code: "unauthenticated"};
  const controller = new AbortController();
  const request = token => fetch(`${NEXA_CONFIG.url}/functions/v1/nexa-chat`, {
    method: "POST",
    signal: body.signal || controller.signal,
    headers: {
      "Authorization": `Bearer ${token}`,
      "apikey": NEXA_CONFIG.anonKey,
      "Content-Type": "application/json",
      "Accept": "text/event-stream"
    },
    body: JSON.stringify({action: "chat", ...body, signal: undefined})
  });
  let response = await request(s.access_token);
  if (response.status === 401) {
    const refreshed = await SB.auth.refreshSession();
    if (refreshed.error) throw mapErr(refreshed.error);
    s = refreshed.data.session;
    if (!s) throw {code: "unauthenticated"};
    response = await request(s.access_token);
  }
  if (!response.ok) {
    let data = null;
    try { data = await response.json(); } catch {}
    throw {code: data?.error?.code || "generic", message: data?.error?.message, data};
  }
  if (!response.body) throw {code: "generic"};
  return {response, controller};
}

const MIME_BY_EXT = {
  txt: "text/plain", md: "text/markdown", csv: "text/csv", json: "application/json", html: "text/html",
  pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp"
};
const SUPPORTED_MIME_TYPES = new Set(Object.values(MIME_BY_EXT));
const fileMime = file => {
  const detected = String(file.type || "").split(";")[0].trim().toLowerCase();
  if (SUPPORTED_MIME_TYPES.has(detected)) return detected;
  return MIME_BY_EXT[file.name.split(".").pop().toLowerCase()] || "";
};

async function uploadFileFunction(file, mimeType, conversationId, onProgress) {
  const s = await session();
  if (!s) throw {code: "unauthenticated"};
  const form = new FormData();
  form.append("action", "upload_file");
  form.append("mime_type", mimeType);
  if (conversationId) form.append("conversation_id", String(conversationId));
  form.append("file", file, file.name);
  return await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${NEXA_CONFIG.url}/functions/v1/nexa-chat`);
    xhr.setRequestHeader("Authorization", `Bearer ${s.access_token}`);
    xhr.setRequestHeader("apikey", NEXA_CONFIG.anonKey);
    xhr.setRequestHeader("Accept", "application/json");
    xhr.upload.addEventListener("progress", event => {
      if (event.lengthComputable && onProgress) onProgress(Math.round(event.loaded / event.total * 100));
    });
    xhr.addEventListener("load", () => {
      let response = {};
      try { response = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(response);
      else reject({code: response?.error?.code || (xhr.status === 413 ? "file_too_large" : "upload_failed")});
    });
    xhr.addEventListener("error", () => reject({code: "network"}));
    xhr.addEventListener("abort", () => reject({code: "upload_cancelled"}));
    xhr.send(form);
  });
}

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
        const imageCredits = ok(await SB.rpc("nexa_image_credit_state"));
        out.user = {id: prof.id, email: s.user.email, name: prof.name, role: prof.role};
        out.stats = st;
        out.billing = {
          image_credits: imageCredits,
          image_generation_enabled: false,
          subscriptions_enabled: false
        };
        out.features = {research_enabled: null, image_analysis: "unknown", status:"unavailable"};
        try {
          const capabilities = await SB.functions.invoke("nexa-chat", {body: {action: "capabilities"}});
          if (!capabilities.error && capabilities.data) {
            out.features = {...capabilities.data, status:"available"};
            out.billing.image_generation_enabled = capabilities.data.image_generation_enabled === true;
          }
        } catch {
          out.features = {research_enabled: null, image_analysis: "unknown", status:"unavailable"};
        }
        out.provider = {configured: true, daily_limit: st.user_daily_limit};
        if (owner) {
          if (!provCache) { try { provCache = (await SB.functions.invoke("nexa-chat", {body: {action: "status"}})).data || {}; } catch { provCache = {}; } }
          out.provider = {configured: !!provCache.configured, model: provCache.model || "", models: provCache.models || (provCache.model ? [provCache.model] : []), host: provCache.host || "", daily_limit: st.daily_request_limit, fallback: provCache.fallback || null};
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
      case "temporary_conversations":
        return {items: ok(await SB.from("nexa_conversations").select("id,title,updated_at")
          .eq("temporary", true).order("updated_at", {ascending: false}).limit(100))};
      case "conversations": {
        const term = q.get("q") || "", cols = "id,title,updated_at";
        if (!term) return {items: ok(await SB.from("nexa_conversations").select(cols).eq("temporary", false).order("updated_at", {ascending: false}).limit(100))};
        const like = "%" + term.replace(/[\\%_]/g, c => "\\" + c) + "%";
        const byTitle = ok(await SB.from("nexa_conversations").select(cols).eq("temporary", false).ilike("title", like).limit(100));
        const hit = ok(await SB.from("nexa_messages").select("conversation_id").ilike("content", like).limit(200));
        const ids = [...new Set(hit.map(h => h.conversation_id))];
        const byBody = ids.length ? ok(await SB.from("nexa_conversations").select(cols).eq("temporary", false).in("id", ids)) : [];
        const map = new Map([...byTitle, ...byBody].map(c => [c.id, c]));
        return {items: [...map.values()].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 100)};
      }
      case "messages": return {items: ok(await SB.from("nexa_messages").select("id,role,content,model,created_at").eq("conversation_id", Number(q.get("id"))).order("id"))};
      case "send": {
        const r = await SB.functions.invoke("nexa-chat", {body: {action: "chat", ...body}});
        if (!r.error) return r.data;
        let data = null;
        try { data = await r.error.context.json(); } catch {}
        throw {code: data?.error?.code || "generic", message: data?.error?.message, data};
      }
      case "stream":
        return await streamChat(body);
      case "generate_image": {
        const r = await SB.functions.invoke("nexa-chat", {body: {action: "generate_image", prompt: body.prompt}});
        if (!r.error) return r.data;
        let data = null;
        try { data = await r.error.context.json(); } catch {}
        throw {code: data?.error?.code || "image_generation_failed", message: data?.error?.message};
      }
      case "projects": {
        if (body.action === "create") {
          const name = typeof body.name === "string" ? body.name.trim() : "";
          const description = typeof body.description === "string" ? body.description.trim() : "";
          const instructions = typeof body.instructions === "string" ? body.instructions.trim() : "";
          if (!name || name.length > 100 || description.length > 1000 || instructions.length > 4000) fail("invalid_project_data");
          return {item: ok(await SB.from("nexa_projects").insert({name, description, instructions}).select().single())};
        }
        if (body.id && body.action === "update") {
          const name = typeof body.name === "string" ? body.name.trim() : "";
          const description = typeof body.description === "string" ? body.description.trim() : "";
          const instructions = typeof body.instructions === "string" ? body.instructions.trim() : "";
          if (!name || name.length > 100 || description.length > 1000 || instructions.length > 4000) fail("invalid_project_data");
          return {item: ok(await SB.from("nexa_projects").update({
            name,
            description,
            instructions,
            archived: body.archived === true,
            updated_at: new Date().toISOString()
          }).eq("id", body.id).select().single())};
        }
        if (body.id && body.action === "delete") { ok(await SB.from("nexa_projects").delete().eq("id", body.id)); return {ok: true}; }
        return {items: ok(await SB.from("nexa_projects").select("*").order("updated_at", {ascending: false}))};
      }
      case "memory": {
        if (body.action === "create" || body.action === "update") {
          const content = typeof body.content === "string" ? body.content.trim() : "";
          if (!content || content.length > 4000) fail("invalid_memory");
          if (body.action === "create") return {item: ok(await SB.from("nexa_memory").insert({content, source: body.source || "user"}).select().single())};
          return {item: ok(await SB.from("nexa_memory").update({content, updated_at: new Date().toISOString()}).eq("id", body.id).select().single())};
        }
        if (body.action === "delete") { ok(await SB.from("nexa_memory").delete().eq("id", body.id)); return {ok: true}; }
        if (body.action === "clear") { const s = await session(); ok(await SB.from("nexa_memory").delete().eq("user_id", s.user.id)); return {ok: true}; }
        return {items: ok(await SB.from("nexa_memory").select("*").order("updated_at", {ascending: false}))};
      }
      case "prompts": {
        if (body.action === "create") return {item: ok(await SB.from("nexa_prompt_library").insert({title: body.title, prompt: body.prompt, category: body.category || "general"}).select().single())};
        if (body.action === "update") return {item: ok(await SB.from("nexa_prompt_library").update({title: body.title, prompt: body.prompt, category: body.category || "general"}).eq("id", body.id).select().single())};
        if (body.action === "delete") { ok(await SB.from("nexa_prompt_library").delete().eq("id", body.id)); return {ok: true}; }
        return {items: ok(await SB.from("nexa_prompt_library").select("*").order("created_at", {ascending: false}))};
      }
      case "files": {
        if (body.action === "delete") {
          const r = await SB.functions.invoke("nexa-chat", {body:{action:"delete_file",file_id:body.id}});
          if (r.error) throw {code:"server_error"};
          return r.data;
        }
        let q = SB.from("nexa_files").select("id,name,mime_type,size_bytes,extracted_text,analysis,conversation_id,created_at").order("created_at", {ascending: false}).limit(100);
        if (body.conversation_id) q = q.eq("conversation_id", body.conversation_id);
        return {items: ok(await q)};
      }
      case "upload": {
        const file = body.file;
        if (!(file instanceof File) || !file.name) fail("invalid_request");
        const allowed = ["text/plain","text/markdown","text/csv","application/json","text/html","application/pdf",
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","image/png","image/jpeg","image/webp"];
        const mimeType = body.mime_type || fileMime(file);
        if (!allowed.includes(mimeType) || file.name.length > 255) fail("invalid_request");
        if (!file.size || file.size > 20 * 1024 * 1024) fail(file.size ? "file_too_large" : "invalid_request");
        return uploadFileFunction(file, mimeType, body.conversation_id, body.onProgress);
      }
      case "shares": {
        if (body.action === "create") {
          const token = randomToken("nexashare").slice(0, 128);
          return {item: ok(await SB.from("nexa_shares").insert({
            conversation_id: body.conversation_id,
            token,
            expires_at: body.expires_at || null
          }).select().single())};
        }
        if (body.action === "delete") { ok(await SB.from("nexa_shares").delete().eq("id", body.id)); return {ok: true}; }
        return {items: ok(await SB.from("nexa_shares").select("*").order("created_at", {ascending: false}))};
      }
      case "shared": {
        const token = q.get("token") || "";
        const r = await SB.rpc("nexa_shared_conversation", {p_token: token});
        if (r.error) throw mapErr(r.error);
        if (!r.data) fail("not_found");
        return r.data;
      }
      case "api_keys": {
        if (body.action === "create") {
          const r = await SB.functions.invoke("nexa-chat", {body:{action:"create_api_key",name:body.name}});
          if (r.error) throw {code:"server_error"};
          return r.data;
        }
        if (body.action === "revoke") {
          const r = await SB.functions.invoke("nexa-chat", {body:{action:"revoke_api_key",key_id:body.id}});
          if (r.error) throw {code:"server_error"};
          return r.data;
        }
        const r = await SB.functions.invoke("nexa-chat", {body:{action:"list_api_keys"}});
        if (r.error) throw {code:"server_error"};
        return r.data;
      }
      case "preferences": {
        const s = await session();
        if (body.action === "save") {
          const prefs = {
            preferred_language: ["auto","en","ar"].includes(body.preferred_language) ? body.preferred_language : "auto",
            response_style: ["concise","balanced","detailed"].includes(body.response_style) ? body.response_style : "balanced",
            memory_enabled: body.memory_enabled !== false,
            updated_at: new Date().toISOString()
          };
          return {item: ok(await SB.from("nexa_preferences").upsert({user_id:s.user.id,...prefs}).select().single())};
        }
        return {item: ok(await SB.from("nexa_preferences").select("*").eq("user_id",s.user.id).maybeSingle())};
      }
      case "rename_conversation": {
        const title = String(body.title || "").replace(/\s+/g, " ").trim();
        if (!title || title.length > 200) fail("invalid_title");
        ok(await SB.from("nexa_conversations").update({title}).eq("id", body.id)); return {ok: true};
      }
      case "conversation_settings": {
        const patch = {};
        if (typeof body.favorite === "boolean") patch.favorite = body.favorite;
        if (typeof body.archived === "boolean") patch.archived = body.archived;
        if (!Object.keys(patch).length) fail("invalid_request");
        ok(await SB.from("nexa_conversations").update(patch).eq("id", body.id)); return {ok:true};
      }
      case "delete_conversation": {
        const r = await SB.functions.invoke("nexa-chat", {body: {action: "delete_conversation", conversation_id: body.id}});
        if (r.error) throw {code: "server_error"};
        return r.data;
      }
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
        const r = await SB.functions.invoke("nexa-chat", {body: {action: "delete_account"}});
        if (r.error) throw {code: "server_error"};
        await SB.auth.signOut(); return {ok: true};
      default: fail("unknown_action");
    }
  } catch (e) { throw mapErr(e); }
}

async function exportData() {
  const s = await session();
  const convs = ok(await SB.from("nexa_conversations").select("id,title,created_at").order("id"));
  for (const c of convs) c.messages = ok(await SB.from("nexa_messages").select("role,content,model,created_at").eq("conversation_id", c.id).order("id"));
  const projects = ok(await SB.from("nexa_projects").select("name,description,instructions,created_at").order("created_at"));
  const memory = ok(await SB.from("nexa_memory").select("content,source,created_at").order("created_at"));
  const prompts = ok(await SB.from("nexa_prompt_library").select("title,prompt,category,created_at").order("created_at"));
  const files = ok(await SB.from("nexa_files").select("name,mime_type,size_bytes,extracted_text,analysis,created_at").order("created_at"));
  const blob = new Blob([JSON.stringify({
    exported_at: new Date().toISOString(),
    user: {email: s.user.email},
    conversations: convs,
    projects,
    memory,
    prompt_library: prompts,
    files
  }, null, 2)], {type: "application/json"});
  const a = Object.assign(document.createElement("a"), {href: URL.createObjectURL(blob), download: "nexa-export.json"});
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
