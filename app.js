"use strict";
const $app = document.getElementById("app");
const store = {get(k, d) { try { return localStorage.getItem(k) || d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} }};
let lang = store.get("lang", (navigator.language || "").startsWith("ar") ? "ar" : "en");
let theme = store.get("theme", "system");
let S = {}, current = 0, busy = false, pending = "", collapsed = store.get("collapsed", "") === "1";
let imageStudioResults = [], imageStudioUserId = "";
const t = k => STRINGS[lang][k] || STRINGS.en[k] || STRINGS[lang].generic;

function applyPrefs() {
  const r = document.documentElement;
  r.lang = lang; r.dir = lang === "ar" ? "rtl" : "ltr";
  if (theme === "system") delete r.dataset.theme; else r.dataset.theme = theme;
}
// DOM helper: text is always inserted as text nodes, never as HTML.
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k.startsWith("on") ? n.addEventListener(k.slice(2), v) : k in n ? n[k] = v : n.setAttribute(k, v);
  n.append(...kids.flat(Infinity).filter(x => x !== null && x !== false));
  return n;
}
const errText = e => e.code === "provider_error" || (e.code === "server_error" && e.message) ? e.message : (STRINGS.en[e.code] ? t(e.code) : t("generic") + (e.code ? " (" + e.code + ")" : ""));

// Minimal safe Markdown: fenced code, headings, lists, bold, inline code, http links.
function inline(text) {
  return text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/).map(p => {
    if (/^`.+`$/.test(p)) return el("code", {dir: "ltr"}, p.slice(1, -1));
    if (/^\*\*.+\*\*$/.test(p)) return el("strong", {}, p.slice(2, -2));
    const m = p.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    return m ? el("a", {href: m[2], target: "_blank", rel: "noopener noreferrer"}, m[1]) : p;
  });
}
function markdown(src) {
  const out = el("div", {className: "md"});
  src.split(/^```/m).forEach((part, i) => {
    if (i % 2) {
      const code = part.replace(/^[^\n]*\n/, "");
      out.append(el("div", {className: "code", dir: "ltr"}, copyBtn(code), el("pre", {}, el("code", {}, code))));
      return;
    }
    let list = null, table = null;
    for (const line of part.split("\n")) {
      if (/^\s*\|.*\|\s*$/.test(line)) {
        if (/^[\s|:-]+$/.test(line)) continue;
        const first = !table;
        if (first) { table = el("table", {dir: "auto"}); out.append(el("div", {className: "scroll"}, table)); list = null; }
        table.append(el("tr", {}, line.trim().slice(1, -1).split("|").map(c => el(first ? "th" : "td", {}, inline(c.trim())))));
        continue;
      }
      table = null;
      const li = line.match(/^\s*(?:[-*]|\d+\.)\s+(.*)/), h = line.match(/^#{1,4}\s+(.*)/);
      if (li) { const tag = /^\s*\d/.test(line) ? "OL" : "UL"; if (!list || list.tagName !== tag) out.append(list = el(tag.toLowerCase(), {dir: "auto"})); list.append(el("li", {}, inline(li[1]))); continue; }
      list = null;
      if (h) out.append(el("h3", {dir: "auto"}, inline(h[1])));
      else if (line.trim()) out.append(el("p", {dir: "auto"}, inline(line)));
    }
  });
  return out;
}
function copyBtn(text) {
  return el("button", {type: "button", className: "iconbtn", title: t("copy"), "aria-label": t("copy"), onclick: async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText(text); b.classList.add("done"); b.title = t("copied"); setTimeout(() => b.classList.remove("done"), 1500); } catch {} }}, icon("copy"));
}

const ICONS = {menu: "M4 7h16M4 12h16M4 17h10", edit: "M5 19h4L19 9l-4-4L5 15zM13 7l4 4", trash: "M5 7h14M9 7V5h6v2m-8 0 1 13h8l1-13", copy: "M9 9h10v11H9zM5 15V4h10", redo: "M19 12a7 7 0 1 1-2-5m2-3v4h-4", dash: "M5 20V11m7 9V4m7 16v-6", theme: "M12 4a8 8 0 1 0 8 8c-5 2-10-3-8-8z", shield: "M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z", home: "M4 11 12 4l8 7v9h-5v-6H9v6H4z", chat: "M4 5h16v11H9l-5 4z", image: "M4 4h16v16H4zM8 14l3-3 5 5m-1-6h.01", settings: "M4 7h9m4 0h3M4 17h3m4 0h9M15 4v6M9 14v6", logout: "M10 4H5v16h5m4-12 4 4-4 4m4-4H9", send: "M12 19V5m-6 6 6-6 6 6", plus: "M12 5v14M5 12h14", check: "M5 12.500l4.500 4.500L19 7", alert: "M12 9v4m0 4h.01M4 20h16L12 4z", eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6", eyeoff: "M3 3l18 18M10.600 6.100A9.500 9.500 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.200 3.800M6.400 6.900C3.700 8.700 2 12 2 12s4 7 10 7c1.600 0 3-.4 4.200-1M9.900 9.900a3 3 0 0 0 4.200 4.200", sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.500 1.500m11 11L19 19M5 19l1.500-1.500m11-11L19 5", monitor: "M3 5h18v11H3zM8 20h8m-4-4v4", star: "M12 2c1 6.5 3.500 9 10 10-6.500 1-10 3.500-10 10-1-6.500-3.500-9-10-10 6.500-1 9-3.500 10-10z"};
ICONS.volume = "M3 9v6h4l5 4V5L7 9H3zm12-1a5 5 0 0 1 0 8m2-11a9 9 0 0 1 0 14";
ICONS.mic = "M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm7-3a7 7 0 0 1-14 0m7 7v4m-4 0h8";
function icon(name) {
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), path = document.createElementNS(ns, "path");
  svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("class", "icon i-" + name); svg.setAttribute("aria-hidden", "true");
  path.setAttribute("d", ICONS[name]); svg.append(path); return svg;
}
// The logo has a light and a dark version; CSS shows the one that fits the background.
const mark = cls => el("span", {className: "mark " + cls, "aria-hidden": "true"}, el("img", {src: "mark.png", alt: "", className: "on-light"}), el("img", {src: "mark-dark.png", alt: "", className: "on-dark"}));
const wordmark = () => el("span", {className: "wordmark", dir: "ltr"}, "NEXA ", el("b", {}, "AI"));
const orbit = () => el("div", {className: "orbit"}, el("img", {src: "mark-dark.png", alt: "NEXA AI"}), el("span", {className: "ring"}), el("span", {className: "ring outer"}), icon("star"));
function autosize(box) { const fit = () => { box.style.height = "auto"; box.style.height = Math.min(box.scrollHeight, 180) + "px"; }; box.addEventListener("input", fit); return fit; }
const sendButton = label => el("button", {className: "primary round", "aria-label": label, title: label}, icon("send"));

const swap = fn => document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches ? document.startViewTransition(fn) : fn();
function toast(text, kind = "ok") {
  let box = document.getElementById("toasts");
  if (!box) { box = el("div", {id: "toasts", role: "status", "aria-live": "polite"}); document.body.append(box); }
  const n = el("div", {className: "toast " + kind}, icon(kind === "ok" ? "check" : "alert"), el("span", {}, text));
  box.append(n); setTimeout(() => { n.classList.add("out"); setTimeout(() => n.remove(), 250); }, 2800);
}
function strength(pw) { return Math.min(4, (pw.length >= 10) + (/[a-z]/.test(pw) && /[A-Z\u0600-\u06FF]/.test(pw)) + /\d/.test(pw) + /[^\w\s]/.test(pw)); }
function passwordField(label, name, extra = {}, meter = false) {
  const inp = el("input", {name, type: "password", required: true, dir: "auto", ...extra});
  const eye = el("button", {type: "button", className: "iconbtn eye", "aria-label": t("showPw"), onclick: () => {
    const show = inp.type === "password"; inp.type = show ? "text" : "password";
    eye.replaceChildren(icon(show ? "eyeoff" : "eye")); eye.setAttribute("aria-label", t(show ? "hidePw" : "showPw")); inp.focus();
  }}, icon("eye"));
  const caps = el("small", {className: "caps", hidden: true}, t("capsOn"));
  inp.addEventListener("keyup", e => { caps.hidden = !(e.getModifierState && e.getModifierState("CapsLock")); });
  inp.addEventListener("blur", () => { caps.hidden = true; });
  const bar = meter ? el("div", {className: "meter", "data-s": "0"}, el("i"), el("i"), el("i"), el("i"), el("small", {})) : null;
  if (bar) inp.addEventListener("input", () => { const n = inp.value ? Math.max(1, strength(inp.value)) : 0; bar.dataset.s = n; bar.lastChild.textContent = n ? t(["", "pwWeak", "pwOk", "pwGood", "pwStrong"][n]) : ""; });
  return el("label", {}, t(label), el("div", {className: "pwrow"}, inp, eye), caps, bar);
}
function segmented(options, value, onpick) {
  const wrap = el("div", {className: "seg", role: "radiogroup"});
  options.forEach(([v, label, ic]) => wrap.append(el("button", {type: "button", role: "radio", "aria-checked": String(v === value), className: v === value ? "on" : "", onclick: e => {
    wrap.querySelectorAll("button").forEach(b => { const on = b === e.currentTarget; b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on)); });
    onpick(v);
  }}, ic ? icon(ic) : null, label)));
  return wrap;
}

async function refresh() { S = await api("state"); }
const isDark = () => theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
const iconBtn = (name, label, onclick, cls = "") => el("button", {type: "button", className: "iconbtn " + cls, title: label, "aria-label": label, onclick}, icon(name));
const themeBtn = () => iconBtn("theme", t("theme"), () => { theme = isDark() ? "light" : "dark"; store.set("theme", theme); swap(applyPrefs); });
const brand = href => el("a", {className: "brand", href}, mark("small"), wordmark());
let activeVoiceStop = null;
let activeVoiceOptionsCleanup = null;
function stopVoiceCapture() {
  const stop = activeVoiceStop;
  activeVoiceStop = null;
  if (stop) stop();
  if ("speechSynthesis" in window) speechSynthesis.cancel();
}
function cleanupVoiceOptions() {
  const cleanup = activeVoiceOptionsCleanup;
  activeVoiceOptionsCleanup = null;
  if (cleanup) cleanup();
}
window.addEventListener("pagehide", () => { stopVoiceCapture(); cleanupVoiceOptions(); });
const go = hash => { stopVoiceCapture(); if (location.hash === hash) route(); else location.hash = hash; };

let routeId = 0;
async function route() {
  stopVoiceCapture();
  cleanupVoiceOptions();
  const id = ++routeId;
  applyPrefs();
  try {
    await refresh();
    const userId = S.user?.id || "";
    if (userId !== imageStudioUserId) {
      imageStudioResults = [];
      imageStudioUserId = userId;
    }
    if (id !== routeId) return;
    document.body.classList.remove("drawer-open");
    const page = location.hash.slice(1);
    if (page.startsWith("share-")) return sharedView(page.slice(6));
    if (page === "privacy") return privacyView();
    if (!S.user) return page === "login" ? authView("login") : page === "register" ? authView("register") : landingView();
    await shell({dashboard: "dashboard", settings: "settings", workspace: "workspace", studio: "studio", plans: "plans"}[page] || "chat", id);
  } catch (e) { $app.replaceChildren(el("main", {className: "narrow"}, el("p", {className: "error"}, errText(e)), el("button", {type: "button", className: "primary", onclick: route}, t("reload")))); }
}

function input(label, name, type, extra = {}) { return el("label", {}, t(label), el("input", {name, type, required: true, dir: "auto", ...extra})); }
function checkbox(label, name, checked, required) { return el("label", {className: "check"}, el("input", {type: "checkbox", name, value: "yes", checked, required}), el("span", {}, t(label))); }
function form(fields, submit, handler) {
  const msg = el("p", {className: "error", role: "alert"});
  const button = el("button", {className: "primary"}, el("span", {className: "label"}, t(submit)), el("span", {className: "spin", "aria-hidden": "true"}));
  return el("form", {className: "stack", onsubmit: async e => {
    e.preventDefault(); msg.className = "error"; msg.textContent = ""; button.disabled = true; button.classList.add("loading");
    try { await handler(Object.fromEntries(new FormData(e.target)), msg, e.target); } catch (x) { msg.textContent = errText(x); e.target.classList.remove("shake"); void e.target.offsetWidth; e.target.classList.add("shake"); }
    button.disabled = false; button.classList.remove("loading");
  }}, fields, button, msg);
}
function langSelect() {
  return el("select", {className: "lang", "aria-label": t("language"), onchange: e => { lang = e.target.value; store.set("lang", lang); route(); }},
    [["en", "English"], ["ar", "العربية"]].map(([v, n]) => el("option", {value: v, selected: v === lang}, n)));
}
function composer(placeholder, onSend) {
  const box = el("textarea", {rows: 1, dir: "auto", placeholder: t(placeholder), "aria-label": t(placeholder), maxLength: 8000});
  const fit = autosize(box), button = sendButton(t("send"));
  const node = el("form", {className: "composer", onsubmit: e => { e.preventDefault(); onSend(); }}, box, button);
  box.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing && matchMedia("(pointer: fine)").matches) { e.preventDefault(); onSend(); } });
  return {node, box, button, fit, set(v) { box.value = v; fit(); }};
}

function landingView() {
  const c = composer("ask", () => { if (!c.box.value.trim()) return; pending = c.box.value; go(S.registration ? "#register" : "#login"); });
  $app.replaceChildren(el("div", {className: "landing"},
    el("div", {className: "night"},
      el("header", {className: "top"}, brand("#"), el("div", {className: "actions"}, langSelect(), themeBtn(), el("a", {className: "button", href: "#register"}, t("register")), el("a", {className: "button", href: "#login"}, t("login")))),
      el("div", {className: "intro"}, orbit(), el("h1", {}, t("heroTitle")), el("p", {}, t("heroSub")), c.node,
        el("a", {className: "button cta", href: "#register"}, t("register")), S.registration ? null : el("p", {className: "note"}, t("closed")))),
    el("div", {className: "features"}, [1, 2, 3].map(n => el("div", {}, el("h2", {}, t(`f${n}t`)), el("p", {className: "muted"}, t("f" + n))))),
    el("footer", {}, el("a", {href: "#privacy"}, t("privacyTitle")), el("small", {className: "muted"}, t("disclaimer")))));
}
async function sharedView(token) {
  let data;
  try { data = await api("shared", {}, "&token=" + encodeURIComponent(token)); }
  catch { $app.replaceChildren(el("main",{className:"narrow"},el("h1",{},"Shared conversation unavailable"))); return; }
  const view = el("main",{className:"document"}, el("div",{className:"top"},brand("#")), el("h1",{dir:"auto"},data.conversation?.title || "Shared conversation"));
  (data.messages || []).forEach(m => view.append(el("article",{className:m.role},markdown(m.content))));
  $app.replaceChildren(view);
}
function privacyView() {
  $app.replaceChildren(el("main", {className: "document"}, el("div", {className: "top"}, brand("#"), el("div", {className: "actions"}, langSelect(), themeBtn())),
    el("h1", {}, t("privacyTitle")), [1, 2, 3, 4, 5].map(n => [el("h2", {}, t(`p${n}h`)), el("p", {}, t("pv" + n))]),
    el("h2", {}, t("imagePrivacyHeading")), el("p", {}, t("imagePrivacyNote")),
    el("p", {}, el("a", {href: "#"}, t("back")))));
}
function authView(mode) {
  const reg = mode === "register";
  queueMicrotask(() => { if (matchMedia("(pointer: fine)").matches) $app.querySelector("main input")?.focus(); });
  $app.replaceChildren(el("div", {className: "auth"},
    el("div", {className: "stage night"}, orbit(), el("p", {className: "stage-name", dir: "ltr"}, "NEXA ", el("b", {}, "AI")), el("p", {}, t("tagline"))),
    el("main", {}, el("a", {href: "#", className: "authmark"}, mark("medium")), el("h1", {}, t(mode)),
      reg && !S.registration ? el("p", {className: "warn"}, t("closed")) : form([reg ? input("name", "name", "text", {autocomplete: "name"}) : null, input("email", "email", "email", {autocomplete: "email"}), passwordField("password", "password", {autocomplete: reg ? "new-password" : "current-password"}, reg),
        reg ? [checkbox("accept", "accept", false, true), el("a", {href: "#privacy", target: "_blank"}, t("privacyTitle"))] : null], mode,
        async d => { await api(mode, d); go("#chat"); }),
      el("div", {className: "auth-foot"}, el("a", {href: reg ? "#login" : "#register"}, t(reg ? "login" : "register")), langSelect()))));
}

async function shell(page, id) {
  const history = el("div", {className: "history"});
  const search = el("input", {type: "search", placeholder: t("search"), "aria-label": t("search"), oninput: () => { clearTimeout(search.timer); search.timer = setTimeout(loadList, 300); }});
  const title = el("span", {className: "title", dir: "auto"});
  const main = el("main", {className: "page-" + page});
  const toggle = () => {
    if (matchMedia("(max-width: 860px)").matches) document.body.classList.toggle("drawer-open");
    else { collapsed = !collapsed; store.set("collapsed", collapsed ? "1" : ""); root.classList.toggle("collapsed", collapsed); }
  };
  const close = () => document.body.classList.remove("drawer-open");
  const navLink = (p, ic, label) => el("a", {href: "#" + p, className: "navitem" + (p === page ? " on" : ""), onclick: close}, icon(ic), el("span", {}, t(label)));
  const newChat = () => { if (busy) return; current = 0; store.set("nexa_project_id",""); store.set("nexa_temporary",""); store.set("nexa_open_temporary",""); close(); go("#chat"); };
  const side = el("aside", {id: "side"},
    el("div", {className: "side-head"}, brand("#chat"), iconBtn("menu", t("menu"), toggle)),
    el("button", {type: "button", className: "new", onclick: newChat}, icon("plus"), t("newChat")),
    search, history,
    el("a", {href: "#settings", className: "me", onclick: close}, el("span", {className: "av"}, [...S.user.name.trim()][0]?.toUpperCase() || "?"), el("span", {className: "who"}, el("b", {dir: "auto"}, S.user.name), el("small", {className: "muted", dir: "ltr"}, S.user.email))),
    el("nav", {}, navLink("chat", "chat", "chat"), navLink("studio", "image", "imageStudio"), navLink("plans", "star", "plans"), navLink("dashboard", "dash", "dashboard"), navLink("workspace", "star", "workspace"), navLink("settings", "settings", "settings"), navLink("privacy", "shield", "privacyTitle"),
      el("button", {type: "button", className: "navitem out", onclick: async () => { await api("logout", {}); current = 0; pending = ""; store.set("nexa_temporary",""); store.set("nexa_open_temporary",""); go("#"); }}, icon("logout"), el("span", {}, t("logout")))));
  const mobileNav = el("nav", {className: "mobile-nav", "aria-label": t("primaryNav")},
    navLink("chat", "chat", "chat"), navLink("studio", "image", "imageStudio"),
    navLink("plans", "star", "plans"), navLink("settings", "settings", "settings"));
  const root = el("div", {className: "shell" + (collapsed ? " collapsed" : "")}, side, el("div", {className: "scrim", onclick: close}),
    el("div", {className: "pane"}, el("header", {className: "bar"}, iconBtn("menu", t("menu"), toggle, "opener"), title, themeBtn(), iconBtn("plus", t("newChat"), newChat, "barnew")), main), mobileNav);
  $app.replaceChildren(root);

  async function loadList() {
    const items = (await api("conversations", undefined, "&q=" + encodeURIComponent(search.value))).items;
    const day = new Date().toISOString().slice(0, 10);
    const rows = list => el("ul", {}, list.map(c => el("li", {className: +c.id === current && page === "chat" ? "on" : ""},
      el("button", {type: "button", className: "open", dir: "auto", onclick: () => { if (busy) return; current = +c.id; store.set("nexa_temporary",""); store.set("nexa_open_temporary",""); close(); go("#chat"); }}, c.title),
      iconBtn("edit", t("rename"), async () => { const v = prompt(t("renameAsk"), c.title); if (v?.trim()) { await api("rename_conversation", {id: +c.id, title: v}); await loadList(); } }),
      iconBtn("trash", t("del"), async () => { if (busy || !confirm(t("confirmDel"))) return; await api("delete_conversation", {id: +c.id}); if (+c.id === current) { current = 0; go("#chat"); } else await loadList(); }))));
    const groups = [["today_g", items.filter(c => c.updated_at.startsWith(day))], ["earlier", items.filter(c => !c.updated_at.startsWith(day))]];
    history.replaceChildren(...groups.filter(g => g[1].length).flatMap(([k, list]) => [el("h2", {}, t(k)), rows(list)]));
    if (!items.length) history.append(el("p", {className: "muted"}, t("none")));
    title.textContent = page !== "chat" ? t(page) : items.find(c => +c.id === current)?.title || "NEXA AI";
  }
  await loadList();
  if (id !== routeId) return;
  if (page === "chat") await chatView(main, loadList);
  else if (page === "dashboard") dashboardView(main);
  else if (page === "workspace") workspaceView(main);
  else if (page === "studio") imageStudioView(main);
  else if (page === "plans") plansView(main);
  else settingsView(main);
}

function dashboardView(main) {
  const p = S.provider, s = S.stats, owner = S.user.role === "owner";
  const stat = (k, v) => el("div", {}, el("dt", {}, t(k)), el("dd", {}, String(v)));
  main.append(el("div", {className: "page"}, el("h1", {dir: "auto"}, `${t("welcome")}, ${S.user.name}`),
    el("dl", {className: "stats"}, stat("conversations", s.conversations), stat("messages", s.messages),
      stat(owner ? "today" : "yourLimit", owner ? s.requests_today : `${s.requests_today - s.errors_today} / ${p.daily_limit}`),
      owner ? [stat("errors", s.errors_today), stat("tokens", s.tokens_month), stat("members", S.site.members)] : null),
    owner ? [el("h2", {}, t("provider")), el("p", {className: "provider"}, el("span", {className: "dot" + (p.configured ? " ready" : "")}), el("bdi", {}, p.configured ? p.model : t("notConfigured"))),
      p.fallback ? el("p", {className: "provider"}, el("span", {className: "dot"}), el("bdi", {}, p.fallback.model), el("small", {className: "muted"}, t("fallback"))) : null,
      el("p", {className: "muted"}, t("later"))] : null));
}

function imageStudioView(main) {
  const credits = S.billing?.image_credits || {};
  const enabled = S.billing?.image_generation_enabled === true;
  const creditValue = el("b", {}, String(Number(credits.balance || 0)));
  const prompt = el("textarea", {
    className: "image-prompt",
    rows: 4,
    maxLength: 2048,
    required: true,
    dir: "auto",
    placeholder: t("imagePromptPlaceholder"),
    "aria-label": t("imagePromptLabel")
  });
  const error = el("p", {className: "error", role: "alert"});
  const status = el("p", {className: "muted image-generation-status", role: "status", "aria-live": "polite"});
  const results = el("div", {className: "studio-results"});
  const generate = el("button", {
    type: "button",
    className: "primary studio-generate",
    disabled: !enabled || Number(credits.balance || 0) < 1,
    onclick: async () => {
      const description = prompt.value.trim();
      error.textContent = "";
      if (!description) {
        error.textContent = t("invalid_image_prompt");
        prompt.focus();
        return;
      }
      generate.disabled = true;
      status.textContent = t("imageGenerating");
      try {
        const result = await api("generate_image", {prompt: description});
        if (typeof result?.image_data_url !== "string" ||
            !result.image_data_url.startsWith("data:image/jpeg;base64,")) {
          throw {code: "image_generation_failed"};
        }
        imageStudioResults.unshift({image_data_url: result.image_data_url, prompt: description});
        imageStudioResults = imageStudioResults.slice(0, 6);
        if (Number.isInteger(result.credits?.balance)) {
          S.billing.image_credits.balance = result.credits.balance;
          creditValue.textContent = String(result.credits.balance);
        }
        renderResults();
        status.textContent = t("imageGenerationDone");
      } catch (e) {
        error.textContent = errText(e);
        status.textContent = "";
      } finally {
        generate.disabled = !enabled || Number(S.billing?.image_credits?.balance || 0) < 1;
      }
    }
  }, icon("image"), t(enabled ? "generateImage" : "providerSetupRequired"));
  function renderResults() {
    if (!imageStudioResults.length) {
      results.replaceChildren(el("div", {className: "gallery-empty"}, icon("image"), el("p", {}, t("imageGalleryEmpty"))));
      return;
    }
    results.replaceChildren(...imageStudioResults.map((item, index) => el("article", {className: "studio-result-card"},
      el("img", {src: item.image_data_url, alt: t("generatedImageAlt"), loading: "lazy"}),
      el("p", {dir: "auto"}, item.prompt),
      el("a", {className: "button image-download", href: item.image_data_url, download: `nexa-image-${index + 1}.jpg`}, t("downloadImage")))));
  }
  renderResults();
  main.append(el("div", {className: "page studio-page"},
    el("div", {className: "studio-heading"},
      el("div", {}, el("p", {className: "eyebrow"}, t("imageStudio")), el("h1", {}, t("studioTitle")),
        el("p", {className: "muted"}, t("studioIntro"))),
      el("a", {className: "credit-chip", href: "#plans"}, icon("star"),
        el("span", {}, creditValue, el("small", {}, t("imageCredits"))))),
    el("section", {className: "studio-card"},
      el("div", {className: "studio-art", "aria-hidden": "true"}, icon("image"), el("span", {}, "N")),
      el("span", {className: "status-pill" + (enabled ? " ready" : "")}, el("i"), t(enabled ? "imageServiceReady" : "imageServiceOff")),
      el("h2", {}, enabled ? t("studioReadyTitle") : t("studioSetupTitle")),
      el("p", {className: "muted"}, enabled ? t("studioReadyBody") : t("studioSetupBody")),
      el("div", {className: "studio-form"},
        el("label", {}, t("imagePromptLabel"), prompt),
        generate,
        error,
        status,
        el("small", {className: "muted"}, t("safeImagesOnly")),
        el("small", {className: "muted"}, t("imagePrivacyNote")))),
    el("section", {className: "studio-gallery"},
      el("div", {className: "section-heading"}, el("h2", {}, t("yourImages")), el("span", {className: "muted"}, t("downloadOnly"))),
      results)));
}

function plansView(main) {
  const credits = S.billing?.image_credits || {};
  const nextReset = credits.renews_at
    ? new Date(credits.renews_at).toLocaleDateString(lang === "ar" ? "ar" : "en", {year: "numeric", month: "short", day: "numeric", timeZone: "UTC"})
    : "";
  main.append(el("div", {className: "page plans-page"},
    el("p", {className: "eyebrow"}, t("plans")),
    el("h1", {}, t("plansTitle")),
    el("p", {className: "muted plans-intro"}, t("plansIntro")),
    el("section", {className: "current-plan"},
      el("div", {}, el("span", {className: "status-pill ready"}, el("i"), t("currentPlan")),
        el("h2", {}, t("freePlan")),
        el("p", {className: "muted"}, t("freePlanDescription"))),
      el("div", {className: "plan-credit-total"}, el("b", {}, String(Number(credits.balance || 0))),
        el("span", {}, `/ ${Number(credits.monthly_allowance || 10)} ${t("creditsPerMonth")}`))),
    el("p", {className: "reset-note"}, nextReset ? t("creditResetDate").replace("{date}", nextReset) : t("creditResetMonthly")),
    el("div", {className: "plan-list"},
      ["plus", "pro"].map(plan => el("article", {className: "plan-card"},
        el("span", {className: "status-pill"}, el("i"), t("planPreview")),
        el("h2", {}, t(plan === "plus" ? "plusPlan" : "proPlan")),
        el("p", {className: "muted"}, t("planPriceNotSet")),
        el("button", {type: "button", disabled: true}, t("checkoutDisabled"))))),
    el("p", {className: "billing-notice", role: "status"}, t("billingSetupNotice"))));
}

async function chatView(main, loadList) {
  const log = el("div", {className: "log", "aria-live": "polite"}), msg = el("p", {className: "error", role: "alert"});
  const c = composer("type", () => send({}));
  let activeAbort = null;
  let attachedFileIds = [];
  let attachedFiles = [];
  let uploadsInProgress = 0;
  let selectedModel = "";
  let selectedMode = "chat";
  const agentOptions = [
    ["general", "agent_general"],
    ["researcher", "agent_researcher"],
    ["coder", "agent_coder"],
    ["tutor", "agent_tutor"],
    ["writer", "agent_writer"]
  ];
  const savedAgent = store.get("nexa_agent", "general");
  let selectedAgent = agentOptions.some(([value]) => value === savedAgent) ? savedAgent : "general";
  const agentSelect = el("select", {
    "aria-label": t("agent"),
    title: t("agent"),
    onchange: e => { selectedAgent = e.target.value; store.set("nexa_agent", selectedAgent); }
  }, agentOptions.map(([value, label]) => el("option", {value, selected: value === selectedAgent}, t(label))));
  const modelSelect = el("select", {"aria-label": "Model", onchange: e => { selectedModel = e.target.value; }},
    [["", "Default"], ...(S.provider.models || []).map(m => [m, m])].map(([v,n]) => el("option", {value:v}, n)));
  const modeHint = el("small", {className:"muted", role:"status"});
  const updateModeHint = () => {
    modeHint.textContent = selectedMode !== "research" ? "" :
      S.features?.research_enabled === true ? t("researchEnabled") :
      S.features?.research_enabled === false ? t("researchDisabled") : t("researchStatusUnknown");
  };
  const modeSelect = el("select", {"aria-label": t("mode"), onchange: e => { selectedMode = e.target.value; updateModeHint(); }},
    [["chat","modeChat"],["research","modeResearch"],["code","modeCode"]].map(([v,n]) => el("option", {value:v}, t(n))));
  updateModeHint();
  const fileInput = el("input", {type:"file", multiple:true, accept:".txt,.md,.csv,.json,.html,.pdf,.docx,.xlsx,.png,.jpg,.jpeg,.webp", "aria-label":t("attachFiles")});
  const fileTray = el("div", {className:"file-tray", "aria-live":"polite"});
  const fileHint = el("small", {className:"file-hint muted"}, t("fileSupportHint"));
  const formatSize = size => size < 1024 * 1024 ? `${Math.max(1,Math.round(size/1024))} KB` : `${(size/1024/1024).toFixed(1)} MB`;
  async function uploadFiles(files) {
    for (const file of files) {
      if (file.size > 20 * 1024 * 1024) { toast(t("fileTooLarge"), "err"); continue; }
      const progress = el("span", {className:"file-progress-value"});
      const status = el("small", {className:"file-status"}, t("uploading"));
      const remove = el("button", {type:"button",className:"file-remove","aria-label":t("removeFile"),disabled:true,textContent:"×"});
      const chip = el("div",{className:"file-chip"},el("span",{className:"file-name",title:file.name},file.name),el("span",{className:"file-size"},formatSize(file.size)),status,el("span",{className:"file-progress"},progress),remove);
      const entry = {id:null, chip, remove};
      remove.addEventListener("click", async () => {
        remove.disabled = true;
        try {
          if (entry.id) await api("files",{action:"delete",id:entry.id});
          attachedFiles = attachedFiles.filter(item => item !== entry);
          attachedFileIds = attachedFileIds.filter(id => id !== entry.id);
          chip.remove();
        } catch (error) {
          remove.disabled = false;
          toast(errText(error),"err");
        }
      });
      attachedFiles.push(entry);
      fileTray.append(chip);
      uploadsInProgress++;
      if (!busy) c.button.disabled = true;
      try {
        const uploaded = await api("upload", {
          file,
          conversation_id:current || null,
          onProgress:percent => { progress.style.width = `${percent}%`; status.textContent = `${percent}%`; }
        });
        entry.id = uploaded.item?.id || null;
        if (entry.id) attachedFileIds.push(entry.id);
        const statusKey = uploaded.analysis_status === "storage_only" ? "imageStorageOnly" :
          uploaded.analysis_status === "no_text" ? "fileTextUnavailable" : "fileReady";
        const statusWarning = uploaded.analysis_status !== "ready";
        status.textContent = t(statusKey);
        status.classList.add(statusWarning ? "warning" : "ready");
        remove.disabled = false;
      } catch (error) {
        status.textContent = t("uploadFailed");
        status.classList.add("failed");
        remove.disabled = false;
        remove.setAttribute("aria-label",t("removeFile"));
        toast(errText(error),"err");
      } finally {
        uploadsInProgress--;
        if (!busy) c.button.disabled = uploadsInProgress > 0;
      }
    }
  }
  fileInput.addEventListener("change", async () => {
    const files = Array.from(fileInput.files || []);
    fileInput.value = "";
    await uploadFiles(files);
  });
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const speechOutputAvailable = "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
  const voiceStatus = el("small", {className:"voice-status muted", role:"status", "aria-live":"polite"});
  const idleVoiceMessage = () => !SpeechRecognition
    ? t("voiceInputUnsupported")
    : speechOutputAvailable ? t("voicePrivacy") : `${t("voicePrivacy")} ${t("voiceOutputUnsupported")}`;
  const listeningVoiceMessage = () => speechOutputAvailable
    ? t("voiceListening")
    : `${t("voiceListening")} ${t("voiceOutputUnsupported")}`;
  const voiceSelect = el("select", {
    "aria-label":t("voiceSelection"),
    title:t("voiceSelectionHint"),
    disabled:!speechOutputAvailable,
    onchange:e => store.set(`nexa_tts_voice_${lang}`, e.target.value)
  });
  let voiceSession = null;
  let speechRequestId = 0;
  const voiceIdentity = voice => voice.voiceURI || `${voice.name}|${voice.lang}`;
  const getLanguageVoices = () => speechOutputAvailable
    ? speechSynthesis.getVoices().filter(voice => (voice.lang || "").toLowerCase().startsWith(lang === "ar" ? "ar" : "en"))
    : [];
  const populateVoiceOptions = () => {
    const voices = getLanguageVoices();
    const savedVoice = store.get(`nexa_tts_voice_${lang}`, "");
    const selectedVoice = voices.some(voice => voiceIdentity(voice) === savedVoice) ? savedVoice : "";
    if (savedVoice && voices.length && !selectedVoice) store.set(`nexa_tts_voice_${lang}`, "");
    voiceSelect.replaceChildren(
      el("option", {value:""}, t("voiceAuto")),
      ...voices.map(voice => el("option", {value:voiceIdentity(voice)}, `${voice.name} (${voice.lang})`))
    );
    voiceSelect.value = selectedVoice;
    voiceSelect.disabled = !speechOutputAvailable;
  };
  const speechVoicesChanged = () => populateVoiceOptions();
  if (speechOutputAvailable) {
    populateVoiceOptions();
    speechSynthesis.addEventListener?.("voiceschanged", speechVoicesChanged);
    activeVoiceOptionsCleanup = () => speechSynthesis.removeEventListener?.("voiceschanged", speechVoicesChanged);
  }
  const preferredVoice = () => {
    const languageVoices = getLanguageVoices();
    const savedVoice = store.get(`nexa_tts_voice_${lang}`, "");
    const selected = languageVoices.find(voice => voiceIdentity(voice) === savedVoice);
    if (selected) return selected;
    const score = voice => {
      let value = voice.default ? 1 : 0;
      if (/natural|neural|premium|enhanced/i.test(voice.name)) value += 20;
      else if (/google|microsoft|apple|siri/i.test(voice.name)) value += 5;
      if (voice.localService) value += 1;
      return value;
    };
    return languageVoices.sort((a, b) => score(b) - score(a))[0] ?? null;
  };
  const setVoiceButton = active => {
    const label = t(active ? "voiceStop" : "voiceStart");
    voiceBtn.replaceChildren(icon("mic"), el("span", {className:"voice-visible-label"}, label));
    voiceBtn.title = label;
    voiceBtn.setAttribute("aria-label", label);
    voiceBtn.setAttribute("aria-pressed", String(active));
    voiceBtn.classList.toggle("is-active", active);
    chat.classList.toggle("voice-active", active);
  };
  const speakText = (text, session = null) => new Promise(resolve => {
    const requestId = ++speechRequestId;
    if (!speechOutputAvailable) {
      toast(t("voiceOutputUnsupported"), "err");
      resolve(requestId);
      return;
    }
    const spokenText = text
      .replace(/```[\s\S]*?```/g, ` ${t("voiceCodeOmitted")} `)
      .replace(/```[\s\S]*$/g, ` ${t("voiceCodeOmitted")} `)
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\[([^\]]+)\]\((?:https?:\/\/)[^)]+\)/g, "$1")
      .replace(/^\s{0,3}#{1,6}\s*/gm, "")
      .replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, "")
      .replace(/[|*_~]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    const sentences = spokenText.match(/[^.!?؟۔]+[.!?؟۔]*\s*/gu) || [spokenText];
    const chunks = [];
    let pending = "";
    for (const sentence of sentences) {
      let remainder = sentence.trim();
      while (remainder.length > 420) {
        let splitAt = remainder.lastIndexOf(" ", 420);
        if (splitAt < 160) splitAt = 420;
        chunks.push(remainder.slice(0, splitAt).trim());
        remainder = remainder.slice(splitAt).trim();
      }
      if (pending && pending.length + remainder.length + 1 > 420) {
        chunks.push(pending);
        pending = remainder;
      } else {
        pending = [pending, remainder].filter(Boolean).join(" ");
      }
    }
    if (pending) chunks.push(pending);
    const voice = preferredVoice();
    let index = 0;
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (session) session.utterance = null;
      resolve(requestId);
    };
    const speakNext = () => {
      if (settled) return;
      if (requestId !== speechRequestId || (session && voiceSession !== session) || index >= chunks.length) {
        finish();
        return;
      }
      const utterance = new SpeechSynthesisUtterance(chunks[index++]);
      utterance.lang = voice?.lang || (lang === "ar" ? "ar-SA" : "en-US");
      utterance.voice = voice;
      utterance.rate = lang === "ar" ? 0.94 : 0.96;
      utterance.pitch = 1.02;
      utterance.volume = 1;
      utterance.onend = () => {
        if (session?.utterance === utterance) session.utterance = null;
        setTimeout(speakNext, 100);
      };
      utterance.onerror = event => {
        if (event.error !== "canceled" && event.error !== "interrupted") toast(t("voiceSpeechFailed"), "err");
        finish();
      };
      if (session) session.utterance = utterance;
      try { speechSynthesis.speak(utterance); } catch {
        toast(t("voiceSpeechFailed"), "err");
        finish();
      }
    };
    speechSynthesis.cancel();
    speakNext();
  });
  const stopVoiceSession = session => {
    if (voiceSession !== session) return;
    voiceSession = null;
    clearTimeout(session.silenceTimer);
    clearTimeout(session.restartTimer);
    if (activeVoiceStop === session.stop) activeVoiceStop = null;
    const recognition = session.recognition;
    session.recognition = null;
    if (recognition) {
      try { recognition.stop(); } catch {}
    }
    if (speechOutputAvailable) speechSynthesis.cancel();
    voiceStatus.textContent = idleVoiceMessage();
    setVoiceButton(false);
  };
  const scheduleVoiceTurn = (session, delay = 1000) => {
    if (!session.pending.trim() || voiceSession !== session || session.processing) return;
    clearTimeout(session.silenceTimer);
    session.silenceTimer = setTimeout(() => { void submitVoiceTurn(session); }, delay);
  };
  const startVoiceRecognition = session => {
    if (!SpeechRecognition || voiceSession !== session || session.processing || busy || session.recognition) return;
    const recognition = new SpeechRecognition();
    session.recognition = recognition;
    recognition.lang = lang === "ar" ? "ar-SA" : "en-US";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.onresult = event => {
      let finalText = "";
      let interimText = "";
      for (let index = event.resultIndex; index < event.results.length; index++) {
        const result = event.results[index];
        if (result.isFinal) finalText += result[0].transcript;
        else interimText += result[0].transcript;
      }
      if (finalText.trim()) {
        session.pending = [session.pending, finalText.trim()].filter(Boolean).join(" ");
        scheduleVoiceTurn(session);
      }
      voiceStatus.textContent = interimText.trim()
        ? `${t("voiceHearing")} ${interimText.trim()}`
        : t("voiceListening");
    };
    recognition.onspeechend = () => scheduleVoiceTurn(session);
    recognition.onerror = event => {
      if (event.error === "no-speech" || event.error === "aborted") return;
      const message = event.error === "not-allowed" || event.error === "service-not-allowed"
        ? t("voicePermissionDenied") : t("voiceFailed");
      voiceStatus.textContent = message;
      toast(message, "err");
      stopVoiceSession(session);
    };
    recognition.onend = () => {
      if (session.recognition === recognition) session.recognition = null;
      if (voiceSession !== session || session.processing) return;
      if (session.pending.trim()) scheduleVoiceTurn(session, 500);
      else session.restartTimer = setTimeout(() => startVoiceRecognition(session), 300);
    };
    try {
      recognition.start();
      voiceStatus.textContent = listeningVoiceMessage();
    } catch {
      session.recognition = null;
      const message = t("voiceFailed");
      voiceStatus.textContent = message;
      toast(message, "err");
      stopVoiceSession(session);
    }
  };
  async function submitVoiceTurn(session) {
    if (voiceSession !== session || session.processing) return;
    const transcript = session.pending.trim();
    if (!transcript) return;
    if (uploadsInProgress) {
      voiceStatus.textContent = t("waitForUploads");
      session.silenceTimer = setTimeout(() => { void submitVoiceTurn(session); }, 1000);
      return;
    }
    session.pending = "";
    session.processing = true;
    voiceStatus.textContent = t("voiceProcessing");
    try { session.recognition?.stop(); } catch {}
    c.set(transcript);
    await send({voiceTurn:true});
  }
  const voiceBtn = el("button", {
    type:"button",
    className:"iconbtn voice-mode-toggle",
    title:t("voiceStart"),
    "aria-label":t("voiceStart"),
    "aria-pressed":"false",
    disabled:!SpeechRecognition,
    onclick: () => {
      if (voiceSession) { stopVoiceCapture(); return; }
      if (uploadsInProgress || busy) {
        voiceStatus.textContent = t("waitForUploads");
        return;
      }
      const session = {recognition:null, pending:"", processing:false, silenceTimer:0, restartTimer:0, utterance:null, stop:null};
      session.stop = () => stopVoiceSession(session);
      voiceSession = session;
      activeVoiceStop = session.stop;
      setVoiceButton(true);
      startVoiceRecognition(session);
    }
  }, icon("mic"), el("span", {className:"voice-visible-label"}, t("voiceStart")));
  const readLatest = async () => {
    if (busy) return;
    if (!speechOutputAvailable) { toast(t("voiceOutputUnsupported"), "err"); return; }
    const responses = log.querySelectorAll("article.assistant .md");
    const latest = responses[responses.length - 1];
    if (!latest?.textContent?.trim()) { toast(t("voiceNoResponse"), "err"); return; }
    const speechCopy = latest.cloneNode(true);
    speechCopy.querySelectorAll(".code").forEach(block => block.replaceWith(document.createTextNode(t("voiceCodeOmitted"))));
    const session = voiceSession;
    if (session) {
      session.processing = true;
      try { session.recognition?.stop(); } catch {}
    }
    voiceStatus.textContent = session ? t("voiceSpeaking") : idleVoiceMessage();
    const requestId = await speakText(speechCopy.textContent, session);
    if (session && voiceSession === session && requestId === speechRequestId) {
      session.processing = false;
      voiceStatus.textContent = listeningVoiceMessage();
      startVoiceRecognition(session);
    }
  };
  const speakBtn = el("button", {
    type:"button",
    className:"iconbtn voice-read",
    title:t("voiceReadLatest"),
    "aria-label":t("voiceReadLatest"),
    disabled:!speechOutputAvailable,
    onclick:readLatest
  }, icon("volume"), el("span", {className:"sr-only"}, t("voiceReadLatest")));
  voiceStatus.textContent = idleVoiceMessage();
  const attachBtn = el("label", {className:"attach", title:t("attachFiles"), "aria-label":t("attachFiles")}, icon("plus"), el("span", {className:"sr-only"}, t("attachFiles")), fileInput);
  const moreButton = el("button", {
    type:"button",
    className:"iconbtn chat-options",
    title:t("moreOptions"),
    "aria-label":t("moreOptions"),
    "aria-expanded":"false",
    onclick:e => {
      const expanded = chat.classList.toggle("show-more-controls");
      e.currentTarget.setAttribute("aria-expanded", String(expanded));
    }
  }, icon("settings"));
  const controls = el("div", {className: "chat-controls"},
    el("div", {className:"chat-primary-row"}, modeSelect, voiceBtn, attachBtn, moreButton),
    el("div", {className:"chat-advanced-controls"}, agentSelect, modelSelect, voiceSelect, speakBtn));
  const dropHint = el("div",{className:"drop-hint","aria-hidden":"true"},t("dropFiles"));
  const chat = el("div", {className: "chat"}, log, el("div", {className: "dock"}, msg, fileTray, fileHint, voiceStatus, controls, modeHint, c.node, el("small", {className: "muted"}, S.provider.configured ? t("disclaimer") : t("no_provider"))),dropHint);
  chat.addEventListener("dragover",event=>{event.preventDefault();chat.classList.add("dragover");});
  chat.addEventListener("dragleave",event=>{if(!chat.contains(event.relatedTarget))chat.classList.remove("dragover");});
  chat.addEventListener("drop",event=>{event.preventDefault();chat.classList.remove("dragover");uploadFiles(Array.from(event.dataTransfer?.files||[]));});
  main.append(chat);
  async function loadLog() {
    const items = current ? (await api("messages", undefined, "&id=" + current)).items : [];
    chat.classList.toggle("fresh", !items.length);
    log.replaceChildren(...items.map((m, i) => el("article", {className: m.role}, m.role === "assistant" ? mark("avatar") : null, markdown(m.content),
      el("div", {className: "tools"}, copyBtn(m.content),
        m.role === "user" ? iconBtn("edit", t("edit"), () => { c.set(m.content); c.box.focus(); }) : null,
        m.role === "assistant" && i === items.length - 1 ? iconBtn("redo", t("regenerate"), () => send({regenerate: true})) : null,
        m.model && S.user.role === "owner" ? el("small", {className: "muted", dir: "ltr"}, m.model) : null))));
    if (!items.length) log.append(el("div", {className: "empty"},
      mark("large"),
      el("h1", {dir:"auto"}, t("chatGreeting").replace("{name}", S.user.name)),
      el("p", {className:"muted"}, t("emptyTitle"))));
    chat.querySelector(".chips")?.remove();
    if (!items.length) controls.before(el("div", {className: "chips"}, [1, 2, 3].map(n => el("button", {type: "button", onclick: () => { c.set(t("p" + n)); c.box.focus(); }}, t("s" + n)))));
    if (items.length && items[items.length - 1].role === "user" && !busy) log.append(el("button", {type: "button", className: "retry", onclick: () => send({retry: true})}, icon("redo"), t("retry")));
    log.scrollTop = log.scrollHeight;
  }
  async function send(flags) {
    const again = flags.retry || flags.regenerate, text = c.box.value.trim();
    if (busy && activeAbort) { activeAbort.abort(); return; }
    if (busy) return;
    const voiceSessionForTurn = flags.voiceTurn ? voiceSession : null;
    if (!voiceSessionForTurn) stopVoiceCapture();
    if (uploadsInProgress) { msg.textContent = t("waitForUploads"); return; }
    const content = text || (attachedFileIds.length ? t("analyzeFiles") : "");
    if (!again && !content) return;
    activeAbort = new AbortController();
    busy = true; c.button.disabled = true; msg.textContent = "";
    chat.classList.remove("fresh");
    log.querySelectorAll(":scope > button, :scope > .empty").forEach(b => b.remove());
    chat.querySelector(".chips")?.remove();
    if (!again) log.append(el("article", {className: "user"}, markdown(content)));
    log.append(el("p", {className: "thinking muted", role: "status"}, el("span", {className: "dots"}, el("i"), el("i"), el("i")), t("thinking"))); log.scrollTop = log.scrollHeight;
    const thinking = log.lastElementChild;
    const assistant = el("article", {className: "assistant"}, mark("avatar"));
    const assistantMd = el("div", {className: "md"});
    assistant.append(assistantMd);
    let streamed = "";
    let responseCompleted = false;
    try {
      const temporary = store.get("nexa_temporary", "") === "1" || store.get("nexa_open_temporary", "") === "1";
      const stream = await api("stream", {retry:flags.retry, regenerate:flags.regenerate, content:again ? "" : content, conversation_id:current, temporary, model:selectedModel, mode:selectedMode, agent_id:selectedAgent, file_ids:attachedFileIds, custom_instruction:store.get("nexa_custom_instructions", ""), project_id:Number(store.get("nexa_project_id","")) || null, signal:activeAbort.signal});
      thinking?.remove();
      log.append(assistant);
      c.button.disabled = false;
      c.button.title = "Stop";
      c.button.setAttribute("aria-label", "Stop");
      const reader = stream.response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const {done, value} = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, {stream: true});
        const blocks = buffer.split("\n\n");
        buffer = blocks.pop() || "";
        for (const block of blocks) {
          const eventLine = block.split("\n").find(l => l.startsWith("event: "));
          const dataLine = block.split("\n").find(l => l.startsWith("data: "));
          if (!dataLine) continue;
          const event = eventLine?.slice(7) || "message";
          let data;
          try { data = JSON.parse(dataLine.slice(6)); } catch { continue; }
          if (event === "delta") {
            streamed += data.text || "";
            assistantMd.replaceChildren(markdown(streamed));
            log.scrollTop = log.scrollHeight;
          } else if (event === "done") {
            responseCompleted = true;
            current = data.conversation_id;
            if (data.truncated) msg.textContent = t("response_truncated");
          } else if (event === "research") {
            const sourceLinks = (Array.isArray(data.sources) ? data.sources : []).slice(0, 5).flatMap(source => {
              if (!source || typeof source.url !== "string") return [];
              try {
                const url = new URL(source.url);
                if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return [];
                return [el("a", {href:url.href, target:"_blank", rel:"noopener noreferrer"},
                  el("strong", {}, String(source.title || url.hostname).slice(0, 200)),
                  el("small", {className:"muted", dir:"ltr"}, url.hostname))];
              } catch {
                return [];
              }
            });
            const statusKey = data.status === "disabled" ? "researchDisabled" :
              data.status === "sources" ? "researchSourcesFound" :
              data.status === "unavailable" ? "researchUnavailableStatus" : "researchNoResults";
            const sourcePanel = el("section", {className:"group research-sources", "aria-label":t("researchSources")},
              el("h2", {}, t("researchSources")),
              el("p", {className:"muted"}, t(statusKey)),
              ...sourceLinks);
            log.insertBefore(sourcePanel, assistant);
          } else if (event === "error") {
            msg.textContent = errText({code: data.code});
          }
        }
      }
      if (!again) c.set("");
      if (temporary) {
        store.set("nexa_temporary", "");
        store.set("nexa_open_temporary", "1");
      }
      attachedFileIds = [];
    } catch (e) {
      thinking?.remove();
      if (e.name === "AbortError") {
        if (streamed) {
          assistantMd.replaceChildren(markdown(streamed));
          log.append(assistant);
        }
      } else {
        msg.textContent = errText(e);
      }
      if (!again) c.set("");
    }
    activeAbort = null;
    busy = false; c.button.disabled = uploadsInProgress > 0;
    c.button.title = t("send");
    c.button.setAttribute("aria-label", t("send"));
    if (!chat.isConnected) return;
    await Promise.all([loadList(), loadLog()]);
    let spokenRequestId = null;
    if (voiceSessionForTurn && voiceSession === voiceSessionForTurn) {
      if (responseCompleted && streamed.trim()) {
        if (speechOutputAvailable) {
          voiceStatus.textContent = t("voiceSpeaking");
          spokenRequestId = await speakText(streamed, voiceSessionForTurn);
        } else {
          voiceStatus.textContent = t("voiceOutputUnsupported");
        }
      }
      if (voiceSession === voiceSessionForTurn &&
          (spokenRequestId === null || spokenRequestId === speechRequestId)) {
        voiceSessionForTurn.processing = false;
        voiceStatus.textContent = listeningVoiceMessage();
        startVoiceRecognition(voiceSessionForTurn);
      }
    }
  }
  await loadLog();
  if (pending) { c.set(pending); pending = ""; await send({}); }
}

async function workspaceView(main) {
  const page = el("div", {className: "page"});
  let tab = "projects";
  const tabs = el("div", {className: "tabs"});
  const body = el("div", {className: "tabpanel"});

  async function show() {
    tabs.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.tab === tab));
    body.replaceChildren();
    if (tab === "projects") {
      const list = await api("projects");
      const formNode = form([input("Project name", "name", "text", {maxLength: 100}), input("Description", "description", "text", {maxLength:1000}), el("label", {}, "Instructions", el("textarea", {name: "instructions", rows: 5, maxLength:4000}))], "save",
        async d => { await api("projects", {action: "create", name: d.name, description: d.description, instructions: d.instructions}); await show(); });
      body.append(group("Projects", formNode));
      list.items.forEach(p => body.append(el("div", {className: "group"},
        el("h2", {}, p.name),
        el("p", {className: "muted"}, p.description),
        el("button", {type: "button", onclick: async () => {
          store.set("nexa_project_id", String(p.id));
          current = 0;
          go("#chat");
        }}, "Open project"),
        el("button", {type: "button", onclick: async () => { if (confirm("Delete this project?")) { await api("projects", {action: "delete", id: p.id}); await show(); } }}, "Delete"))));
    }
    if (tab === "memory") {
      const list = await api("memory");
      body.append(group("Memory", form([el("label", {}, "Remember", el("textarea", {name: "content", rows: 3, maxLength: 4000}))], "save",
        async d => { await api("memory", {action: "create", content: d.content}); await show(); })));
      body.append(el("button",{type:"button",className:"button",onclick:async()=>{if(confirm("Clear all memory?")){await api("memory",{action:"clear"});await show();}}},"Clear memory"));
      list.items.forEach(m => body.append(el("div", {className: "group"}, el("small", {className:"muted"}, m.source === "user" ? t("memorySourceUser") : String(m.source || "")), el("p", {}, m.content),
        el("button", {type:"button", onclick: async () => {
          const content = prompt(t("editMemory"), m.content);
          if (content !== null) { await api("memory", {action:"update", id:m.id, content}); await show(); }
        }}, t("editMemory")),
        el("button", {type: "button", onclick: async () => { await api("memory", {action: "delete", id: m.id}); await show(); }}, t("memoryForget")))));
    }
    if (tab === "prompts") {
      const list = await api("prompts");
      body.append(group("Prompt library", form([input("Title", "title", "text", {maxLength: 120}), el("label", {}, "Prompt", el("textarea", {name: "prompt", rows: 5, maxLength: 16000}) )], "save",
        async d => { await api("prompts", {action: "create", title: d.title, prompt: d.prompt}); await show(); })));
      list.items.forEach(p => body.append(el("div", {className: "group"}, el("h2", {}, p.title),
        el("p", {className: "muted"}, p.prompt),
        el("button", {type: "button", onclick: () => { pending = p.prompt; go("#chat"); }}, "Use prompt"),
        el("button", {type: "button", onclick: async () => { await api("prompts", {action: "delete", id: p.id}); await show(); }}, "Delete"))));
    }
    if (tab === "temporary") {
      const list = await api("temporary_conversations");
      body.append(group("Temporary chat", el("p", {className: "muted"}, t("temporaryHelp")),
        el("button", {type: "button", className: "primary", onclick: () => {
          current = 0;
          store.set("nexa_open_temporary", "");
          store.set("nexa_temporary", "1");
          go("#chat");
        }}, t("startTemporaryChat"))));
      list.items.forEach(conversation => body.append(el("div", {className:"group"},
        el("h2", {dir:"auto"}, conversation.title),
        el("small", {className:"muted"}, new Date(conversation.updated_at).toLocaleString()),
        el("button", {type:"button", onclick: () => {
          current = Number(conversation.id);
          store.set("nexa_temporary", "");
          store.set("nexa_open_temporary", "1");
          go("#chat");
        }}, t("openTemporaryChat")),
        el("button", {type:"button", onclick: async () => {
          if (!confirm(t("confirmDel"))) return;
          await api("delete_conversation", {id:conversation.id});
          if (current === Number(conversation.id)) {
            current = 0;
            store.set("nexa_open_temporary", "");
          }
          await show();
        }}, t("del")))));
    }
  }
  [["projects","Projects"],["memory","Memory"],["prompts","Prompt library"],["temporary","Temporary chat"]].forEach(([key,label]) =>
    tabs.append(el("button", {type: "button", "data-tab": key, onclick: () => { tab = key; show(); }}, label)));
  show();
  page.append(el("h1", {}, "NEXA workspace"), tabs, body);
  main.append(page);
}

function fallbackForm(group) {
  const f = S.provider.fallback;
  const field = (label, name, type, value, required) => el("label", {}, t(label), el("input", {name, type, value, required, dir: "ltr", autocomplete: "off"}));
  return group("fallback", el("p", {className: "muted"}, t("fallbackHint")),
    form([field("baseUrl", "base_url", "url", f?.base_url || "https://api.groq.com/openai/v1", true), field("modelName", "model", "text", f?.model || "openai/gpt-oss-120b", true), field(f ? "keyKeep" : "apiKey", "api_key", "password", "", !f)], "save",
      async d => { await api("save_fallback", d); await route(); }),
    f ? el("button", {type: "button", onclick: async () => { await api("save_fallback", {remove: true}); await route(); }}, t("removeFallback")) : null);
}
function siteForm(group) {
  const s = S.site, num = (label, name, max) => el("label", {}, t(label), el("input", {name, type: "number", min: 1, max, value: s[name], required: true}));
  return group("publicAccess", el("p", {className: "warn"}, t("publicWarn")),
    form([checkbox("allowReg", "allow_registration", s.allow_registration, false), num("userLimit", "user_daily_limit", 1000), num("siteLimit", "daily_request_limit", 100000)], "save",
      async (d, msg) => { await api("save_site", d); toast(t("saved")); }));
}
let stab = "account";
function settingsView(main) {
  const owner = S.user.role === "owner";
  const group = (title, ...kids) => el("div", {className: "group"}, el("h2", {}, t(title)), el("div", {className: "stack"}, kids));
  const accountSummary = () => {
    const used = Math.max(0, Number(S.stats.requests_today || 0) - Number(S.stats.errors_today || 0));
    const limit = Math.max(0, Number(S.provider.daily_limit || S.stats.user_daily_limit || 0));
    const percent = limit ? Math.min(100, Math.round(used / limit * 100)) : 0;
    const meter = el("div", {
      className: "usage-ring",
      role: "progressbar",
      "aria-label": t("dailyUsage"),
      "aria-valuemin": "0",
      "aria-valuemax": String(limit),
      "aria-valuenow": String(Math.min(used, limit)),
      "aria-valuetext": `${used} / ${limit}`
    }, el("span", {}, el("b", {}, String(used)), el("small", {}, `/ ${limit}`)));
    meter.style.setProperty("--usage", `${percent}%`);
    return el("section", {className: "account-summary", "aria-label": t("profile")},
      el("div", {className: "account-identity"},
        el("span", {className: "account-avatar", "aria-hidden": "true"}, [...S.user.name.trim()][0]?.toUpperCase() || "?"),
        el("div", {className: "account-details"},
          el("h2", {dir: "auto"}, S.user.name),
          el("p", {dir: "ltr"}, S.user.email),
          el("span", {className: "role-pill"}, t(owner ? "roleOwner" : "roleMember"))),
        meter),
      el("dl", {className: "account-stats"},
        el("div", {}, el("dt", {}, t("conversations")), el("dd", {}, String(S.stats.conversations))),
        el("div", {}, el("dt", {}, t("messages")), el("dd", {}, String(S.stats.messages)))));
  };
  const panels = {
    account: () => [
      accountSummary(),
      group("profile", form([input("name", "name", "text", {value: S.user.name, autocomplete: "name", maxLength: 100}), el("label", {}, t("email"), el("input", {value: S.user.email, disabled: true, dir: "ltr"}))], "save",
        async d => { await api("update_profile", d); await refresh(); toast(t("saved")); })),
      group("customInstructions", el("p", {className:"muted"}, t("customInstructionsHint")),
        form([el("label", {}, t("instructions"), el("textarea", {name:"instructions", rows:5, maxLength:4000, value:store.get("nexa_custom_instructions","")}))], "save",
          async d => { store.set("nexa_custom_instructions", d.instructions || ""); toast(t("saved")); })),
      group("personalPreferences", el("p",{className:"muted"},t("personalPreferencesHint")),
        form([el("label",{},t("preferredLanguage"),el("select",{name:"preferred_language"},el("option",{value:"auto"},t("auto")),el("option",{value:"en"},t("english")),el("option",{value:"ar"},t("arabic")))),
          el("label",{},t("responseStyle"),el("select",{name:"response_style"},el("option",{value:"concise"},t("concise")),el("option",{value:"balanced",selected:true},t("balanced")),el("option",{value:"detailed"},t("detailed")))),
          checkbox("enableMemory","memory_enabled",true,false)],"save",
          async d => { await api("preferences",{action:"save",preferred_language:d.preferred_language,response_style:d.response_style,memory_enabled:d.memory_enabled==="yes"});toast(t("saved")); })),
      group("changePw", form([passwordField("current", "current", {autocomplete: "current-password"}), passwordField("newPw", "new", {autocomplete: "new-password"}, true)], "save",
        async (d, msg, f) => { await api("change_password", d); f.reset(); toast(t("saved")); }))],
    appearance: () => [group("appearance",
      el("div", {className: "field"}, el("span", {}, t("language")), segmented([["en", "English"], ["ar", "العربية"]], lang, v => { lang = v; store.set("lang", v); route(); })),
      el("div", {className: "field"}, el("span", {}, t("theme")), segmented([["system", t("system"), "monitor"], ["light", t("light"), "sun"], ["dark", t("dark"), "theme"]], theme, v => { theme = v; store.set("theme", v); swap(applyPrefs); })))],
    data: () => [
      group("data", el("p", {className: "muted"}, t("privacy")), el("button", {type: "button", className: "button", onclick: () => exportData().catch(e => toast(errText(e), "err"))}, t("export")), el("a", {href: "#privacy"}, t("privacyTitle"))),
      group("Share conversation", el("p", {className: "muted"}, store.get("nexa_open_temporary", "") === "1" ? t("temporaryCannotShare") : t("shareHint")),
        el("button", {type:"button", disabled:store.get("nexa_open_temporary", "") === "1", onclick: async () => {
          if (!current) { toast("Open a conversation first", "err"); return; }
          const created = await api("shares", {action:"create", conversation_id:current});
          const link = location.origin + location.pathname + "#share-" + created.item.token;
          await navigator.clipboard?.writeText(link).catch(() => {});
          toast("Share link copied");
        }}, "Create share link")),
      group("Developer API", el("p", {className:"muted"},"Generate an API key for authenticated API access."),
        form([input("Key name","name","text",{maxLength:100})],"save", async d => {
          const created = await api("api_keys",{action:"create",name:d.name});
          prompt("Developer API key (copy it now)", created.key);
        })),
      owner ? null : group("deleteAccount", el("p", {className: "muted"}, t("deleteHint")), form([passwordField("current", "current", {autocomplete: "current-password"})], "deleteAccount",
        async d => { if (!confirm(t("deleteHint"))) return; await api("delete_account", d); current = 0; go("#"); }))],
    admin: () => [siteForm(group), el("p", {className: "muted"}, t("keysNote"))],
  };
  const tabs = ["account", "appearance", "data", ...(owner ? ["admin"] : [])];
  if (!tabs.includes(stab)) stab = "account";
  const body = el("div", {className: "tabpanel"});
  const bar = el("div", {className: "tabs", role: "tablist"}, tabs.map(k => el("button", {type: "button", role: "tab", "data-k": k, onclick: () => { stab = k; show(); }}, t("tab_" + k))));
  function show() {
    bar.querySelectorAll("button").forEach(b => { const on = b.dataset.k === stab; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); });
    body.replaceChildren(...panels[stab]().flat().filter(Boolean));
  }
  show();
  main.append(el("div", {className: "page"}, el("h1", {}, t("settings")), bar, body));
}

window.addEventListener("hashchange", route);
window.addEventListener("keydown", e => { if (e.key === "Escape") document.body.classList.remove("drawer-open"); });
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
route();
