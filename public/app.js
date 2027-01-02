(() => {
  "use strict";
  const TYPES = [
    { id: "all", label: "All" },
    { id: "landing", label: "Landing page" },
    { id: "business", label: "Business website" },
    { id: "retail", label: "Retail" },
    { id: "ecommerce", label: "E-commerce" },
  ];
  const THEMES = { padel: "Padel & sports", automotive: "Automotive", furniture: "Furniture & home" };
  // Retail = showcase/catalog only, no cart/checkout UI. E-commerce = has cart/checkout/buy-now
  // UI (demo-level, no real payment gateway required). No template is tagged "retail" yet —
  // every current Fashion/Jewelry/Electronics/Furniture design already ships cart UI, so they
  // stay under "ecommerce" per the 2027-01-02 split decision. This filter exists for the next
  // showcase-only design that gets added.
  const CAT_LABEL = { landing: "Landing page", business: "Business website", retail: "Retail", ecommerce: "E-commerce" };

  const WA_NUMBER = "628970865888";
  const WA_DEFAULT = "Hi, saya ada kebutuhan buat website";
  const waLink = (msg) => `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(msg)}`;
  // design key is derived from the id, so new templates need no extra work: "luxurycars-2" -> "luxurycars2"
  const designKey = (t) => t.id.replace(/-/g, "");
  const waForDesign = (t) => waLink(`Hi, saya tertarik dengan design ${designKey(t)} dan ingin tanya lebih lanjut.`);

  const $ = (s) => document.querySelector(s);
  const grid = $("#grid"), typesEl = $("#types"), themesEl = $("#themes"), q = $("#q");
  const countEl = $("#count"), clearBtn = $("#clear"), activeTagEl = $("#activeTag");
  const empty = $("#empty"), emptyText = $("#emptyText"), emptyClear = $("#emptyClear");

  const state = { type: "all", theme: "all", tag: "", q: "", open: "" };
  let data = [];

  function readUrl() {
    const p = new URLSearchParams(location.search);
    state.type = TYPES.some(t => t.id === p.get("type")) ? p.get("type") : "all";
    state.theme = THEMES[p.get("theme")] ? p.get("theme") : "all";
    state.tag = p.get("tag") || "";
    state.q = p.get("q") || "";
    state.open = p.get("t") || "";
    q.value = state.q;
  }
  function writeUrl() {
    const p = new URLSearchParams();
    if (state.type !== "all") p.set("type", state.type);
    if (state.theme !== "all") p.set("theme", state.theme);
    if (state.tag) p.set("tag", state.tag);
    if (state.q) p.set("q", state.q);
    if (state.open) p.set("t", state.open);
    const s = p.toString();
    history.replaceState(null, "", s ? "?" + s : location.pathname);
  }

  const norm = (s) => s.toLowerCase();
  const matches = (t, skip) => {
    if (skip !== "type" && state.type !== "all" && t.category !== state.type) return false;
    if (skip !== "theme" && state.theme !== "all" && t.theme !== state.theme) return false;
    if (state.tag && !t.tags.includes(state.tag)) return false;
    if (state.q) {
      const hay = norm([t.name, t.label, t.description, THEMES[t.theme], CAT_LABEL[t.category], ...t.tags].join(" "));
      if (!state.q.split(/\s+/).every(w => hay.includes(norm(w)))) return false;
    }
    return true;
  };

  function el(tag, attrs = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") n.className = v; else if (k === "text") n.textContent = v; else n.setAttribute(k, v);
    }
    kids.forEach(k => n.append(k));
    return n;
  }

  function renderControls() {
    typesEl.replaceChildren(...TYPES.map(t => {
      const n = t.id === "all" ? data.filter(x => matches(x, "type")).length : data.filter(x => x.category === t.id && matches(x, "type")).length;
      const total = t.id === "all" ? data.length : data.filter(x => x.category === t.id).length;
      const b = el("button", { type: "button", "aria-pressed": String(state.type === t.id) });
      b.append(t.label);
      if (total === 0) { b.disabled = true; b.append(el("span", { class: "soon", text: "Soon" })); }
      else b.append(el("span", { class: "n", text: String(n) }));
      b.addEventListener("click", () => { state.type = t.id; update(); });
      return b;
    }));
    const themeBtn = (id, label) => {
      const b = el("button", { type: "button", class: "chip", "aria-pressed": String(state.theme === id), text: label });
      b.addEventListener("click", () => { state.theme = id; update(); });
      return b;
    };
    themesEl.replaceChildren(themeBtn("all", "All themes"), ...Object.entries(THEMES).map(([id, l]) => themeBtn(id, l)));
  }

  function card(t) {
    const img = el("img", { src: t.image, alt: `${t.name} template, hero section`, width: "1200", height: "750", loading: "lazy", decoding: "async" });
    const go = el("div", { class: "card__go", "aria-hidden": "true" }, el("span", { text: "View details" }));
    const shot = el("div", { class: "card__shot" }, img, go);
    const link = el("button", { type: "button", class: "card__open", "aria-haspopup": "dialog", "aria-label": `View details for ${t.name} (${t.label})` });
    link.append(t.name);
    link.addEventListener("click", () => openModal(t.id, link));
    const tags = el("div", { class: "tags" }, ...t.tags.map(tag => {
      const b = el("button", { type: "button", class: "tag", "aria-pressed": String(state.tag === tag), text: tag });
      b.addEventListener("click", () => { state.tag = state.tag === tag ? "" : tag; update(); });
      return b;
    }));
    const body = el("div", { class: "card__body" },
      el("div", { class: "card__meta" }, el("span", { class: "card__cat" }, CAT_LABEL[t.category], el("span", { class: "card__theme", text: THEMES[t.theme] || t.theme }))),
      el("div", { class: "card__title" }, el("h3", {}, link), el("span", { class: "card__id", text: t.label })),
      el("p", { class: "card__desc", text: t.description }),
      tags);
    return el("article", { class: "card" }, shot, body);
  }

  // ---- detail pop-up + floating WhatsApp button ----
  const modal = $("#modal"), wa = $("#wa"), waLabel = $("#waLabel");
  const page = [document.querySelector(".top"), document.querySelector("main"), document.querySelector(".foot"), document.querySelector(".skip")];
  let lastFocus = null;

  function setWa(href, label) { wa.href = href; waLabel.textContent = label; }

  function fillModal(t) {
    $("#mImg").src = t.image; $("#mImg").alt = `${t.name} template, hero section`;
    $("#mCat").textContent = CAT_LABEL[t.category]; $("#mTheme").textContent = THEMES[t.theme] || t.theme;
    $("#mTitle").textContent = t.name; $("#mLabel").textContent = t.label; $("#mDesc").textContent = t.description;
    $("#mTags").replaceChildren(...t.tags.map(tag => el("span", { class: "tag", text: tag })));
    $("#mView").href = t.url;
    $("#mView").setAttribute("aria-label", `View site: ${t.name} (${t.label}), opens in a new tab`);
  }

  function openModal(id, trigger) {
    const t = data.find(x => x.id === id);
    if (!t) { state.open = ""; return; }
    lastFocus = trigger || document.activeElement;
    state.open = id;
    fillModal(t);
    modal.hidden = false;
    document.body.classList.add("locked");
    page.forEach(n => n && n.setAttribute("inert", ""));
    setWa(waForDesign(t), "Ask about this design");
    modal.querySelector(".modal__panel").scrollTop = 0;
    modal.querySelector(".modal__x").focus();
    writeUrl();
  }

  function closeModal() {
    if (modal.hidden) return;
    modal.hidden = true;
    state.open = "";
    document.body.classList.remove("locked");
    page.forEach(n => n && n.removeAttribute("inert"));
    setWa(wa.dataset.default, "Chat on WhatsApp");
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
    writeUrl();
  }

  modal.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

  function update() {
    const list = data.filter(t => matches(t));
    grid.replaceChildren(...list.map(card));
    renderControls();
    const filtered = state.type !== "all" || state.theme !== "all" || state.tag || state.q;
    countEl.textContent = `${list.length} of ${data.length} templates`;
    clearBtn.hidden = !filtered;
    activeTagEl.hidden = !state.tag;
    activeTagEl.textContent = state.tag ? `Tag: ${state.tag}` : "";
    empty.hidden = list.length > 0;
    grid.hidden = list.length === 0;
    emptyText.textContent = list.length === 0 ? "No templates match these filters yet." : "";
    writeUrl();
  }

  function clearAll() { state.type = "all"; state.theme = "all"; state.tag = ""; state.q = ""; q.value = ""; update(); }
  clearBtn.addEventListener("click", clearAll);
  emptyClear.addEventListener("click", clearAll);
  q.addEventListener("input", () => { state.q = q.value.trim(); update(); });

  fetch("templates.json").then(r => r.json()).then(d => { data = d; readUrl(); const t0 = state.open; state.open = ""; update(); if (t0) openModal(t0, grid); })
    .catch(() => { countEl.textContent = "Could not load the template list. Please refresh."; });
})();
