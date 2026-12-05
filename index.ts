// NEXA AI chat and platform Edge Function.
import { createClient } from "npm:@supabase/supabase-js@2";
import pdfParse from "npm:pdf-parse@1.1.1";
import mammoth from "npm:mammoth@1.8.0";
import * as XLSX from "npm:xlsx@0.18.5";

const cors = {
  "Access-Control-Allow-Headers": "authorization, apikey, x-nexa-key, x-client-info, content-type, accept",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const env = (key: string) => Deno.env.get(key) ?? "";
const host = (url: string) => { try { return new URL(url).host; } catch { return "unknown"; } };
const encodeSse = (event: string, data: unknown) =>
  `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

function allowedOrigin(origin: string | null) {
  if (!origin) return true;
  const allowed = (env("ALLOWED_ORIGIN") || "https://nexa-ai.ilogia-eg.com")
    .split(",").map((value) => value.trim()).filter(Boolean);
  return allowed.includes(origin);
}
function corsHeaders(origin: string | null) {
  const configured = (env("ALLOWED_ORIGIN") || "https://nexa-ai.ilogia-eg.com").split(",")[0].trim();
  return { ...cors, "Access-Control-Allow-Origin": origin || configured };
}
function json(body: unknown, status = 200, origin: string | null = null) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders(origin), "Content-Type": "application/json" } });
}
function err(code: string, status: number, message = "", extra: Record<string, unknown> = {}, origin: string | null = null) {
  return json({ error: { code, message }, ...extra }, status, origin);
}

function providerList() {
  const max = Number(env("AI_MAX_TOKENS")) || 1500;
  const primary = {
    base_url: env("AI_BASE_URL"),
    api_key: env("AI_API_KEY"),
    model: env("AI_MODEL"),
    max_tokens: max,
  };
  const fallback = {
    base_url: env("FALLBACK_BASE_URL"),
    api_key: env("FALLBACK_API_KEY"),
    model: env("FALLBACK_MODEL"),
    max_tokens: max,
  };
  return [primary, fallback].filter((p) => p.base_url && p.api_key && p.model);
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const FILE_TYPES = new Set([
  "text/plain",
  "text/markdown",
  "text/csv",
  "application/json",
  "text/html",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "image/png",
  "image/jpeg",
  "image/webp",
]);

const AGENT_INSTRUCTIONS: Record<string, string> = {
  general: "Act as a thoughtful general-purpose assistant. Clarify ambiguity and give accurate, useful answers.",
  researcher: "Act as a careful research analyst. Separate verified evidence from inference, cite provided sources, and state uncertainty. Only perform a live web search when the user explicitly selects Research mode.",
  coder: "Act as a senior software engineer. Prefer secure, maintainable solutions, explain important tradeoffs, and never claim to have run code or changed files unless that actually happened.",
  tutor: "Act as a patient tutor. Explain concepts progressively, adapt to the learner, and use short examples or questions to check understanding.",
  writer: "Act as a skilled writing assistant. Preserve the user's intent, audience, and requested tone; ask before inventing facts or commitments.",
};

async function extractFileText(mimeType: string, bytes: Uint8Array) {
  if (mimeType === "application/pdf") {
    const parsed = await pdfParse(bytes);
    return String(parsed.text || "").slice(0, 12000);
  }
  if (mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    const parsed = await mammoth.extractRawText({ arrayBuffer: bytes.buffer });
    return String(parsed.value || "").slice(0, 12000);
  }
  if (mimeType === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") {
    const workbook = XLSX.read(bytes, { type: "array" });
    return workbook.SheetNames.slice(0, 10).map((sheetName) =>
      `Sheet: ${sheetName}\n${XLSX.utils.sheet_to_csv(workbook.Sheets[sheetName]).slice(0, 6000)}`
    ).join("\n\n").slice(0, 12000);
  }
  if (mimeType.startsWith("text/") || mimeType === "application/json") {
    return new TextDecoder("utf-8", { fatal: false }).decode(bytes).replace(/<[^>]*>/g, " ").slice(0, 12000);
  }
  return "";
}

async function researchSearch(query: string) {
  const apiKey = env("BRAVE_SEARCH_API_KEY");
  if (!apiKey) return [];
  const response = await fetch(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=5`, {
    headers: { Accept: "application/json", "X-Subscription-Token": apiKey },
  });
  if (!response.ok) return [];
  const data = await response.json();
  return (data.web?.results ?? []).slice(0, 5).map((item: Record<string, unknown>) => ({
    title: String(item.title ?? ""),
    url: String(item.url ?? ""),
    description: String(item.description ?? ""),
  })).filter((item: { url: string }) => item.url);
}

async function authenticate(req: Request, db: ReturnType<typeof createClient>) {
  const authorization = req.headers.get("Authorization") ?? "";
  if (/^Bearer \S{20,}$/i.test(authorization)) {
    const token = authorization.replace(/^Bearer /i, "");
    const { data: { user } } = await db.auth.getUser(token);
    if (user) return { user, method: "session" as const };
  }

  const apiKey = req.headers.get("x-nexa-key")?.trim();
  if (apiKey?.startsWith("nexa_")) {
    const hash = await sha256(apiKey);
    const { data } = await db.from("nexa_api_keys").select("user_id,revoked_at,permissions").eq("key_hash", hash).is("revoked_at", null).maybeSingle();
    if (data?.user_id) {
      await db.from("nexa_api_keys").update({ last_used_at: new Date().toISOString() }).eq("key_hash", hash);
      const { data: { user } } = await db.auth.admin.getUserById(data.user_id);
      if (user) return { user, method: "api_key" as const, permissions: data.permissions ?? [] };
    }
  }
  return null;
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (!allowedOrigin(origin)) return err("origin_not_allowed", 403, "", {}, origin);
  if (req.method === "OPTIONS") return new Response("ok", { status: 200, headers: corsHeaders(origin) });
  if (req.method !== "POST") return err("method_not_allowed", 405, "", {}, origin);

  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
  const authentication = await authenticate(req, db);
  if (!authentication) return err("unauthenticated", 401, "", {}, origin);
  const { user } = authentication;

  const { data: profile } = await db.from("nexa_profiles").select("role").eq("id", user.id).maybeSingle();
  if (!profile) return err("unauthenticated", 401, "", {}, origin);
  const owner = profile.role === "owner";

  const raw = await req.text();
  if (raw.length > 30000) return err("invalid_request", 413, "", {}, origin);
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return err("bad_json", 400, "", {}, origin); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return err("bad_json", 400, "", {}, origin);
  if (authentication.method === "api_key" &&
      (body.action !== "chat" || !authentication.permissions.includes("chat"))) {
    return err("forbidden", 403, "", {}, origin);
  }

  const providers = providerList();
  if (body.action === "status") {
    if (!owner) return err("forbidden", 403, "", {}, origin);
    const extraModels = (env("AI_MODELS") || "").split(",").map((value) => value.trim()).filter(Boolean);
    const models = [...new Set([providers[0]?.model, ...extraModels].filter(Boolean))];
    return json({
      configured: providers.length > 0,
      model: providers[0]?.model ?? "",
      models,
      host: providers[0] ? host(providers[0].base_url) : "",
      fallback: providers[1] ? { model: providers[1].model, base_url: providers[1].base_url } : null,
    }, 200, origin);
  }

  if (body.action === "delete_account") {
    if (authentication.method !== "session") return err("session_required", 403, "", {}, origin);
    if (owner) return err("forbidden", 403, "", {}, origin);
    const { error } = await db.rpc("nexa_delete_account_by_id", { p_user_id: user.id });
    if (error) return err("server_error", 500, "", {}, origin);
    const deleted = await db.auth.admin.deleteUser(user.id);
    if (deleted.error) return err("server_error", 500, "", {}, origin);
    return json({ ok: true }, 200, origin);
  }

  if (body.action === "create_api_key") {
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 100) : "";
    if (!name) return err("invalid_name", 422, "", {}, origin);
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    const key = "nexa_" + [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    const hash = await sha256(key);
    const { data, error } = await db.from("nexa_api_keys").insert({
      user_id: user.id,
      name,
      key_hash: hash,
      key_prefix: key.slice(0, 12),
      permissions: ["chat"],
    }).select("id,name,key_prefix,created_at").single();
    if (error) return err("server_error", 500, "", {}, origin);
    return json({ ok: true, key, item: data }, 200, origin);
  }

  if (body.action === "revoke_api_key") {
    const keyId = Number(body.key_id);
    if (!Number.isInteger(keyId) || keyId <= 0) return err("invalid_request", 422, "", {}, origin);
    const { error } = await db.from("nexa_api_keys").update({ revoked_at: new Date().toISOString() })
      .eq("id", keyId).eq("user_id", user.id);
    if (error) return err("server_error", 500, "", {}, origin);
    return json({ ok: true }, 200, origin);
  }

  if (body.action === "list_api_keys") {
    const { data, error } = await db.from("nexa_api_keys")
      .select("id,name,key_prefix,last_used_at,revoked_at,created_at")
      .eq("user_id", user.id).order("created_at", { ascending: false });
    if (error) return err("server_error", 500, "", {}, origin);
    return json({ items: data ?? [] }, 200, origin);
  }

  if (body.action === "register_file") {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const mimeType = typeof body.mime_type === "string" ? body.mime_type.toLowerCase() : "";
    const storagePath = typeof body.storage_path === "string" ? body.storage_path : "";
    const size = Number(body.size_bytes);
    const conversationId = body.conversation_id ? Number(body.conversation_id) : null;
    if (!name || name.length > 255 || !FILE_TYPES.has(mimeType) ||
        !Number.isSafeInteger(size) || size < 0 || size > 20 * 1024 * 1024) {
      return err("invalid_request", 422, "", {}, origin);
    }
    if (!storagePath.startsWith(`${user.id}/`) || storagePath.includes("..") || storagePath.includes("\\")) {
      return err("forbidden", 403, "", {}, origin);
    }
    if (conversationId !== null) {
      if (!Number.isSafeInteger(conversationId) || conversationId <= 0) return err("invalid_request", 422, "", {}, origin);
      const { data: conversation } = await db.from("nexa_conversations").select("id")
        .eq("id", conversationId).eq("user_id", user.id).maybeSingle();
      if (!conversation) return err("not_found", 404, "", {}, origin);
    }

    const folder = user.id;
    const fileName = storagePath.slice(folder.length + 1);
    const listed = await db.storage.from("nexa-files").list(folder, { search: fileName });
    if (listed.error || !listed.data?.some((file) => file.name === fileName)) {
      return err("upload_not_found", 404, "", {}, origin);
    }

    const downloaded = await db.storage.from("nexa-files").download(storagePath);
    if (downloaded.error) return err("upload_not_found", 404, "", {}, origin);
    const bytes = new Uint8Array(await downloaded.data.arrayBuffer());
    if (bytes.byteLength !== size) return err("invalid_upload", 422, "", {}, origin);

    let extracted = "";
    let extractionError = false;
    try {
      extracted = await extractFileText(mimeType, bytes);
    } catch {
      extractionError = true;
    }
    const { data, error } = await db.from("nexa_files").insert({
      user_id: user.id,
      conversation_id: conversationId,
      storage_path: storagePath,
      name,
      mime_type: mimeType,
      size_bytes: size,
      extracted_text: extracted || null,
      analysis: extractionError
        ? "File uploaded, but text extraction failed. The original file is stored."
        : extracted ? `Text extracted (${extracted.length} characters).` : null,
    }).select("id,name,mime_type,size_bytes,storage_path,conversation_id,created_at").single();
    if (error) return err("server_error", 500, "", {}, origin);
    return json({ item: data, extraction_error: extractionError }, 201, origin);
  }

  if (body.action === "analyze_file") {
    const fileId = Number(body.file_id);
    if (!Number.isInteger(fileId) || fileId <= 0) return err("invalid_request", 422, "", {}, origin);
    const { data: file } = await db.from("nexa_files").select("*").eq("id", fileId).eq("user_id", user.id).maybeSingle();
    if (!file) return err("not_found", 404, "", {}, origin);
    if (file.size_bytes > 20 * 1024 * 1024) return err("invalid_request", 413, "", {}, origin);
    const downloaded = await db.storage.from("nexa-files").download(file.storage_path);
    if (downloaded.error) return err("server_error", 500, "", {}, origin);
    const bytes = new Uint8Array(await downloaded.data.arrayBuffer());
    let extracted = "";
    try {
      extracted = await extractFileText(file.mime_type, bytes);
    } catch {
      return err("file_parse_failed", 422, "", {}, origin);
    }
    const analysis = extracted
      ? `Extracted ${extracted.length} characters. The document is ready for file-based conversation.`
      : "No readable text was extracted from this file.";
    await db.from("nexa_files").update({ extracted_text: extracted || null, analysis }).eq("id", file.id).eq("user_id", user.id);
    return json({ ok: true, extracted_text: extracted, analysis }, 200, origin);
  }

  if (body.action !== "chat") return err("unknown_action", 400, "", {}, origin);
  if (!providers.length) return err("no_provider", 503, "", {}, origin);

  const retry = body.retry === true;
  const regenerate = body.regenerate === true;
  const text = typeof body.content === "string" ? body.content.trim() : "";
  const agentId = typeof body.agent_id === "string" ? body.agent_id : "general";
  if (!Object.hasOwn(AGENT_INSTRUCTIONS, agentId)) return err("invalid_agent", 422, "", {}, origin);
  const fileIds = Array.isArray(body.file_ids)
    ? [...new Set(body.file_ids.filter((id) => Number.isSafeInteger(id) && Number(id) > 0).map(Number))].slice(0, 10)
    : [];
  if (!retry && !regenerate && ((!text && !fileIds.length) || text.length > 8000)) {
    return err("invalid_message", 422, "", {}, origin);
  }
  const content = text || "Please analyze the attached file(s).";
  if (fileIds.length) {
    const { data: ownedFiles, error: fileLookupError } = await db.from("nexa_files")
      .select("id").in("id", fileIds).eq("user_id", user.id);
    if (fileLookupError) return err("server_error", 500, "", {}, origin);
    if (ownedFiles?.length !== fileIds.length) return err("file_not_found", 404, "", {}, origin);
  }

  const requestedModel = typeof body.model === "string" ? body.model.trim() : "";
  if (requestedModel && !/^[A-Za-z0-9._:/-]{1,200}$/.test(requestedModel)) {
    return err("invalid_model", 422, "", {}, origin);
  }
  if (requestedModel) {
    const allowedModels = new Set([
      ...providers.map((provider) => provider.model),
      ...(env("AI_MODELS") || "").split(",").map((model) => model.trim()).filter(Boolean),
    ]);
    if (!allowedModels.has(requestedModel)) return err("invalid_model", 422, "", {}, origin);
  }

  const { data: settings } = await db.from("nexa_settings").select("user_daily_limit,daily_request_limit").eq("id", 1).single();
  const reserved = await db.rpc("nexa_reserve_usage", {
    p_user_id: user.id,
    p_user_daily_limit: settings?.user_daily_limit ?? 20,
    p_daily_request_limit: settings?.daily_request_limit ?? 100,
    p_minute_limit: 10,
  });
  if (reserved.error) {
    const code = String(reserved.error.message).includes("user_limit") ? "user_limit" : "rate_limited";
    return err(code, 429, "", {}, origin);
  }
  const reservationId = Number(reserved.data);
  if (!Number.isFinite(reservationId) || reservationId <= 0) return err("server_error", 500, "", {}, origin);

  let conversationId = Number(body.conversation_id) || 0;
  if (conversationId) {
    const { data: conversation } = await db.from("nexa_conversations").select("id,project_id,system_instruction,mode,temporary")
      .eq("id", conversationId).eq("user_id", user.id).maybeSingle();
    if (!conversation) return err("not_found", 404, "", {}, origin);
  }

  let replaceId: number | null = null;
  if (retry || regenerate) {
    if (!conversationId) return err("nothing_to_retry", 409, "", {}, origin);
    const { data: last } = await db.from("nexa_messages").select("id,role").eq("conversation_id", conversationId)
      .order("id", { ascending: false }).limit(1).maybeSingle();
    if (last?.role !== (regenerate ? "assistant" : "user")) return err("nothing_to_retry", 409, "", {}, origin);
    if (regenerate) replaceId = last.id;
  } else {
    if (!conversationId) {
      const temporary = body.temporary === true;
      const projectId = Number(body.project_id) || null;
      const mode = typeof body.mode === "string" && ["chat", "research", "code"].includes(body.mode) ? body.mode : "chat";
      const { data: conversation, error } = await db.from("nexa_conversations").insert({
        user_id: user.id,
        title: content.replace(/\s+/g, " ").slice(0, 60),
        temporary,
        project_id: projectId,
        mode,
        system_instruction: typeof body.custom_instruction === "string" ? body.custom_instruction.slice(0, 4000) : null,
        model: requestedModel || null,
      }).select("id").single();
      if (error) return err("server_error", 500, "", {}, origin);
      conversationId = conversation.id;
    }
    await db.from("nexa_messages").insert({ conversation_id: conversationId, role: "user", content });
  }

  if (fileIds.length) await db.from("nexa_files").update({ conversation_id: conversationId }).in("id", fileIds).eq("user_id", user.id);

  const conversationUpdate: Record<string, unknown> = { updated_at: new Date().toISOString(), model: requestedModel || null };
  if (typeof body.custom_instruction === "string") conversationUpdate.system_instruction = body.custom_instruction.slice(0, 4000);
  await db.from("nexa_conversations").update(conversationUpdate).eq("id", conversationId).eq("user_id", user.id);

  let historyQuery = db.from("nexa_messages").select("role,content").eq("conversation_id", conversationId).order("id", { ascending: false }).limit(30);
  if (replaceId) historyQuery = historyQuery.lt("id", replaceId);
  const { data: history } = await historyQuery;
  const messages: Array<{ role: string; content: string }> = [
    { role: "system", content: "You are NEXA AI, a secure helpful assistant. Answer in the user's language. Never invent sources. If unsure, say so." },
    { role: "system", content: AGENT_INSTRUCTIONS[agentId] + " You do not have permission to perform external actions. If a task would require sending data, publishing, purchasing, changing an account, or executing code in an external system, explain the proposed action and wait for explicit user approval. Never claim such an action was completed." },
  ];

  const [{ data: memory }, { data: conversation }, { data: project: initialProject }, { data: files }, { data: preferences }] = await Promise.all([
    db.from("nexa_preferences").select("memory_enabled").eq("user_id", user.id).maybeSingle().then(async (preference) =>
      preference.data?.memory_enabled === false
        ? { data: [] }
        : db.from("nexa_memory").select("content").eq("user_id", user.id).order("updated_at", { ascending: false }).limit(20)),
    db.from("nexa_conversations").select("system_instruction,mode,temporary,project_id").eq("id", conversationId).eq("user_id", user.id).maybeSingle(),
    body.project_id ? db.from("nexa_projects").select("instructions").eq("id", Number(body.project_id)).eq("user_id", user.id).maybeSingle() : { data: null },
    db.from("nexa_files").select("name,mime_type,extracted_text,analysis").eq("conversation_id", conversationId).order("created_at", { ascending: false }).limit(10),
    db.from("nexa_preferences").select("preferred_language,response_style").eq("user_id", user.id).maybeSingle(),
  ]);

  let project = initialProject;
  if (!project && conversation?.project_id) {
    const { data: existingProject } = await db.from("nexa_projects").select("instructions")
      .eq("id", conversation.project_id).eq("user_id", user.id).maybeSingle();
    project = existingProject;
  }

  const instructions = [
    conversation?.system_instruction?.trim(),
    project?.instructions?.trim(),
  ].filter(Boolean).join("\n");
  if (instructions) messages.push({ role: "system", content: instructions });
  if (preferences?.preferred_language && preferences.preferred_language !== "auto") {
    messages.push({ role: "system", content: `Preferred response language: ${preferences.preferred_language === "ar" ? "Arabic" : "English"}.` });
  }
  if (preferences?.response_style) {
    messages.push({ role: "system", content: `Preferred response style: ${preferences.response_style}.` });
  }
  if (memory?.length) messages.push({ role: "system", content: "User memory:\n" + memory.map((item) => `- ${item.content}`).join("\n") });
  for (const file of files ?? []) {
    const content = (file.extracted_text || file.analysis || "").slice(0, 12000);
    if (content) messages.push({ role: "system", content: `Attached file ${file.name} (${file.mime_type}):\n${content}` });
  }
  if (conversation?.mode === "research") {
    const sources = await researchSearch(content || history?.[0]?.content || "");
    if (sources.length) {
      messages.push({ role: "system", content: "Use only these real web search results. Cite their URLs in the response and distinguish them from model knowledge:\n" + sources.map((source) => `- ${source.title}: ${source.url}\n  ${source.description}`).join("\n") });
    } else {
      messages.push({ role: "system", content: "No external search provider is configured or returned results. Do not claim live verification or invent citations." });
    }
  }
  if (conversation?.mode === "code") messages.push({ role: "system", content: "Act as a code assistant. Prefer precise, secure, maintainable code and explain important tradeoffs." });
  messages.push(...(history ?? []).reverse().map((item) => ({ role: item.role, content: item.content })));

  const chosen = providers.map((provider) => requestedModel
    ? { ...provider, model: requestedModel }
    : provider);

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      let fullText = "";
      let usedProvider: typeof chosen[number] | null = null;
      let inputTokens: number | null = null;
      let outputTokens: number | null = null;

      for (const provider of chosen) {
        const abort = new AbortController();
        const timer = setTimeout(() => abort.abort(), 60000);
        try {
          const response = await fetch(provider.base_url.replace(/\/$/, "") + "/chat/completions", {
            method: "POST",
            signal: abort.signal,
            headers: { "Content-Type": "application/json", Authorization: "Bearer " + provider.api_key },
            body: JSON.stringify({ model: provider.model, messages, max_tokens: provider.max_tokens, stream: true }),
          });
          if (!response.ok) throw new Error(`provider_${response.status}`);
          if (!response.body) throw new Error("provider_no_stream");

          usedProvider = provider;
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split(/\r?\n/);
            buffer = lines.pop() ?? "";
            for (const line of lines) {
              if (!line.startsWith("data: ")) continue;
              const payload = line.slice(6).trim();
              if (!payload || payload === "[DONE]") continue;
              try {
                const event = JSON.parse(payload);
                const delta = event.choices?.[0]?.delta?.content;
                if (typeof delta === "string" && delta) {
                  fullText += delta;
                  controller.enqueue(encoder.encode(encodeSse("delta", { text: delta })));
                }
                if (event.usage) {
                  inputTokens = event.usage.prompt_tokens ?? inputTokens;
                  outputTokens = event.usage.completion_tokens ?? outputTokens;
                }
              } catch { /* Ignore provider keep-alive or malformed stream frames. */ }
            }
          }
          break;
        } catch (error) {
          fullText = "";
          if (provider === chosen[chosen.length - 1]) {
            await db.rpc("nexa_complete_usage", {
              p_reservation_id: reservationId,
              p_user_id: user.id,
              p_provider: host(provider.base_url),
              p_model: provider.model,
              p_status: "error",
              p_error: "Provider request failed",
            });
            controller.enqueue(encoder.encode(encodeSse("error", { code: owner ? "provider_error" : "busy" })));
            controller.close();
            return;
          }
        } finally {
          clearTimeout(timer);
        }
      }

      if (usedProvider && fullText) {
        await db.from("nexa_messages").insert({
          conversation_id: conversationId,
          role: "assistant",
          content: fullText,
          model: usedProvider.model,
        });
        if (replaceId) await db.from("nexa_messages").delete().eq("id", replaceId).eq("conversation_id", conversationId);
        await db.rpc("nexa_complete_usage", {
          p_reservation_id: reservationId,
          p_user_id: user.id,
          p_provider: host(usedProvider.base_url),
          p_model: usedProvider.model,
          p_status: "ok",
          p_input_tokens: inputTokens,
          p_output_tokens: outputTokens,
        });
        controller.enqueue(encoder.encode(encodeSse("done", { conversation_id: conversationId, model: usedProvider.model })));
      }
      controller.close();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
});
