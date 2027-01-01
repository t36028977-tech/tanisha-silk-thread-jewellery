import {
  supabase,
  supabaseConfigured
} from "./supabase.js";

// ========================================
// TANISHA SILK THREAD JEWELLERY
// COMPLETE WEBSITE SCRIPT
// ========================================
const SELLER_USER_ID = "ce33cf54-de8e-4c22-8103-11e46d990e70";
const IMAGE_BUCKET = "product-images";
const SHOP_WHATSAPP = "919080881602";
const SHOP_EMAIL = "tarunsabari4797@gmail.com";
const SHOP_PAYEE_NAME = "Tanisha Silk Thread Jewellery";
const VAPID_PUBLIC_KEY =
  "BCz5-WWefWvj0uEF6gvY_rL8pBK4jGo1Rcclli2JuGzbwCv-iDbeE3rDJMWRuUwQDNP4z_Gwb_6a13pbPiHXuF8";

const VISITOR_ID_KEY = "tanisha_unique_visitor_id_v1";
const VISITOR_SYNCED_KEY = "tanisha_unique_visitor_synced_v1";

const DEFAULT_CATEGORY_OPTIONS = [
  "Silk Thread Bangles",
  "Jhumkas",
  "Bracelets",
  "Fabric Invisible Chains",
  "Jasmine & Mullai Flowers",
  "Kundan Stone Jewellery",
  "Bridal Sets",
  "Combos"
];

// New Year 2027 celebration window (ends Jan 2, 2027 00:00:00 local time)
const NEW_YEAR_END_MS = new Date(2027, 0, 2, 0, 0, 0).getTime();
const NEW_YEAR_SESSION_KEY = "tanisha_ny2027_session_played_v3";

const POLICIES = {
  shipping: {
    title: "Shipping Info",
    html: `<p><strong>Dispatch Timeline:</strong> Ready-to-ship pieces are typically dispatched within 1–3 business days. Custom or bulk bridal orders may take longer and are confirmed on WhatsApp.</p>
           <p>Shipping is calculated on WhatsApp based on your location and parcel weight.</p>
           <p>Payment details are shared privately inside WhatsApp only after we confirm stock availability and shipping charges.</p>
           <p><strong>Damage &amp; Replacement Note:</strong> If an item arrives damaged, an unboxing video is required to request a replacement.</p>`
  },
  returns: {
    title: "Handmade Return & Damage Policy",
    html: `<p>Because silk thread jewellery and floral accessories are handcrafted in India, minor variations in colour or finish can occur.</p>
           <ul>
             <li><strong>Dispatch Timeline:</strong> Ready-to-ship orders are dispatched within 1–3 business days; custom orders follow the timeline confirmed on WhatsApp.</li>
             <li><strong>Damaged Items:</strong> Damaged, defective, or incorrect items are eligible for replacement only if you share a clear unboxing video and photos on WhatsApp within 24 hours of delivery.</li>
             <li>Custom or made-to-order pieces are non-returnable unless damaged in transit.</li>
           </ul>`
  }
};

let products = [];
let cart = [];
let viewerImages = [];
let viewerIndex = 0;
let preloadedViewerCache = new Map();
let sellerOrdersCache = [];
let sellerOrderChannel = null;
let selectedFormCategories = new Set();

// Track existing image paths while editing a product
let editingOriginalPaths = [];
let editingKeptPaths = [];

// ========================================
// UNIQUE VISITOR TRACKING (1 PER PERSON)
// ========================================
function getOrCreateVisitorId() {
  try {
    let id = localStorage.getItem(VISITOR_ID_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(VISITOR_ID_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

async function trackUniqueVisitor() {
  if (!supabaseConfigured) return;
  try {
    if (localStorage.getItem(VISITOR_SYNCED_KEY) === "1") return;
  } catch {
    return;
  }

  const visitorId = getOrCreateVisitorId();
  if (!visitorId) return;

  try {
    const { error } = await supabase
      .from("site_visitors")
      .insert({ visitor_id: visitorId });

    // Ignore duplicate key error (23505) since visitor already exists
    if (!error || error.code === "23505") {
      localStorage.setItem(VISITOR_SYNCED_KEY, "1");
    }
  } catch (err) {
    console.error("Unique visitor tracking failed:", err);
  }
}

function mountSellerVisitorCard() {
  const dashboard = $("#sellerDashboard");
  if (!dashboard || document.getElementById("sellerVisitorCard")) return;

  const card = document.createElement("div");
  card.id = "sellerVisitorCard";
  card.style.cssText = [
    "display:flex",
    "align-items:center",
    "justify-content:space-between",
    "gap:12px",
    "padding:12px 16px",
    "margin:14px 0 6px",
    "background:#f3e7e9",
    "border:1px solid #eadfe0",
    "border-radius:10px"
  ].join(";");

  card.innerHTML = `
    <div>
      <div style="font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:#8d5267;font-weight:700;">Unique Visitors</div>
      <div style="font-size:11px;color:#66575d;">Each person counted once</div>
    </div>
    <div style="display:flex;align-items:center;gap:10px;">
      <strong id="uniqueVisitorCount" style="font:600 26px 'Playfair Display',serif;color:#65384b;">—</strong>
      <button type="button" id="refreshVisitorCount" class="outline-button" style="padding:6px 10px;font-size:10px;">Refresh</button>
    </div>
  `;

  const tabs = dashboard.querySelector(".dashboard-tabs");
  if (tabs) {
    dashboard.insertBefore(card, tabs);
  } else {
    dashboard.prepend(card);
  }

  $("#refreshVisitorCount")?.addEventListener("click", () => {
    loadUniqueVisitorCount();
  });
}

async function loadUniqueVisitorCount() {
  mountSellerVisitorCard();
  const countEl = $("#uniqueVisitorCount");
  if (!countEl) return;

  try {
    await verifySeller();
    const { count, error } = await supabase
      .from("site_visitors")
      .select("visitor_id", { count: "exact", head: true });
    if (error) throw error;
    countEl.textContent = new Intl.NumberFormat("en-IN").format(count ?? 0);
  } catch (error) {
    console.error("Unable to load unique visitor count:", error);
    countEl.textContent = "—";
  }
}

// ========================================
// NEW YEAR 2027 TOP BANNER (ABOVE HEADER)
// + FULLSCREEN BURST ON FRESH OPEN
// ========================================
function mountNewYearTopBanner() {
  if (Date.now() >= NEW_YEAR_END_MS) {
    document.getElementById("ny2027TopBanner")?.remove();
    return;
  }
  if (document.getElementById("ny2027TopBanner")) return;

  const banner = document.createElement("section");
  banner.id = "ny2027TopBanner";
  banner.setAttribute("aria-label", "Happy New Year 2027 Greeting");
  banner.style.cssText = [
    "position:relative",
    "width:100%",
    "min-height:84px",
    "overflow:hidden",
    "display:flex",
    "align-items:center",
    "justify-content:space-between",
    "gap:10px",
    "padding:10px 14px",
    "background:linear-gradient(115deg,#34262d 0%,#65384b 50%,#34262d 100%)",
    "border-bottom:2px solid #e7c99a",
    "color:#fff",
    "z-index:12"
  ].join(";");

  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:0;";
  banner.appendChild(canvas);

  const cornerLeft = document.createElement("span");
  cornerLeft.textContent = "✦ 2027";
  cornerLeft.style.cssText = [
    "position:relative",
    "z-index:1",
    "padding:5px 10px",
    "border-radius:999px",
    "background:rgba(255,255,255,0.12)",
    "border:1px solid rgba(231,201,154,0.7)",
    "color:#e7c99a",
    "font-size:10px",
    "font-weight:700",
    "letter-spacing:.08em",
    "white-space:nowrap",
    "flex-shrink:0"
  ].join(";");

  const center = document.createElement("div");
  center.style.cssText = "position:relative;z-index:1;text-align:center;flex:1;min-width:0;";
  center.innerHTML = [
    `<div style="font-size:9px;letter-spacing:.2em;text-transform:uppercase;color:#e7c99a;font-weight:700;">Welcome to Tanisha Silk Thread Jewellery</div>`,
    `<div style="font-family:'Playfair Display',serif;font-size:clamp(18px,3.6vw,28px);font-weight:600;line-height:1.15;color:#fff;text-shadow:0 2px 12px rgba(231,201,154,0.45);">Happy New Year 2027</div>`,
    `<div style="font-size:10px;color:#f3e7e9;margin-top:2px;">Wishing you joy, sparkle &amp; handmade elegance</div>`
  ].join("");

  const cornerRight = document.createElement("span");
  cornerRight.textContent = "NEW YEAR ✧";
  cornerRight.style.cssText = cornerLeft.style.cssText;

  banner.appendChild(cornerLeft);
  banner.appendChild(center);
  banner.appendChild(cornerRight);

  document.body.insertBefore(banner, document.body.firstChild);

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (prefersReducedMotion) return;

  const resize = () => {
    const rect = banner.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener("resize", resize, { passive: true });

  const palette = ["#e7c99a", "#ffd875", "#f4a8b8", "#ffffff", "#ff7b9c", "#c89bff"];
  const sparks = [];

  const spawnBannerBurst = () => {
    const rect = banner.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const cx = rect.width * (0.12 + Math.random() * 0.76);
    const cy = rect.height * (0.2 + Math.random() * 0.6);
    const count = 20;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
      const speed = 0.8 + Math.random() * 2.4;
      sparks.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        decay: 0.018 + Math.random() * 0.015,
        r: 1.2 + Math.random() * 1.8,
        color: palette[Math.floor(Math.random() * palette.length)]
      });
    }
  };

  spawnBannerBurst();
  const burstInterval = setInterval(() => {
    if (Date.now() >= NEW_YEAR_END_MS) {
      clearInterval(burstInterval);
      banner.remove();
      window.removeEventListener("resize", resize);
      return;
    }
    spawnBannerBurst();
  }, 950);

  const animateBanner = () => {
    if (!document.body.contains(banner)) return;
    const rect = banner.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx;
      s.y += s.vy;
      s.vy += 0.035;
      s.life -= s.decay;
      if (s.life <= 0) {
        sparks.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = s.color;
      ctx.shadowColor = s.color;
      ctx.shadowBlur = 7;
      ctx.fill();
      ctx.restore();
    }
    requestAnimationFrame(animateBanner);
  };
  requestAnimationFrame(animateBanner);
}

function triggerNewYearCelebrationOnOpen() {
  if (Date.now() >= NEW_YEAR_END_MS) return;

  mountNewYearTopBanner();

  try {
    if (sessionStorage.getItem(NEW_YEAR_SESSION_KEY) === "1") return;
    sessionStorage.setItem(NEW_YEAR_SESSION_KEY, "1");
  } catch {
    // Ignore storage restrictions
  }

  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (prefersReducedMotion) return;

  const wrapper = document.createElement("div");
  wrapper.id = "ny2027Celebration";
  wrapper.setAttribute("aria-hidden", "true");
  wrapper.style.cssText = [
    "position:fixed",
    "inset:0",
    "z-index:60",
    "pointer-events:none",
    "overflow:hidden",
    "transition:opacity 0.9s ease"
  ].join(";");

  const canvas = document.createElement("canvas");
  canvas.style.cssText = "width:100%;height:100%;display:block;";
  wrapper.appendChild(canvas);

  const badge = document.createElement("div");
  badge.innerHTML = [
    `<span style="letter-spacing:.2em;font-size:10px;text-transform:uppercase;color:#e7c99a;display:block;">Welcome to Tanisha Silk Thread Jewellery</span>`,
    `<strong style="font-family:'Playfair Display',serif;font-size:clamp(22px,4vw,34px);font-weight:600;color:#fff;display:block;margin-top:2px;">Happy New Year 2027</strong>`,
    `<small style="font-size:11px;color:#f3e7e9;display:block;margin-top:3px;">Handcrafted joy for every moment</small>`
  ].join("");
  badge.style.cssText = [
    "position:absolute",
    "left:50%",
    "top:24%",
    "transform:translate(-50%,-50%) scale(0.92)",
    "text-align:center",
    "padding:15px 26px",
    "border-radius:24px",
    "background:rgba(52,38,45,0.88)",
    "border:1px solid rgba(231,201,154,0.7)",
    "box-shadow:0 16px 40px rgba(20,13,18,0.34)",
    "backdrop-filter:blur(6px)",
    "opacity:0",
    "transition:opacity 0.6s ease,transform 0.6s ease"
  ].join(";");
  wrapper.appendChild(badge);

  document.body.appendChild(wrapper);

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener("resize", resize, { passive: true });

  const palette = ["#e7c99a", "#f4a8b8", "#ffd875", "#c89bff", "#ffffff", "#ff7b9c"];
  const sparks = [];
  const ribbons = Array.from({ length: 36 }, () => ({
    x: Math.random() * window.innerWidth,
    y: -20 - Math.random() * window.innerHeight * 0.5,
    w: 5 + Math.random() * 6,
    h: 9 + Math.random() * 8,
    vy: 1.4 + Math.random() * 2.2,
    vx: -0.9 + Math.random() * 1.8,
    rot: Math.random() * Math.PI * 2,
    vRot: -0.08 + Math.random() * 0.16,
    color: palette[Math.floor(Math.random() * palette.length)],
    alpha: 0.92
  }));

  const launchBurst = (cx, cy, count = 44) => {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.22;
      const speed = 1.9 + Math.random() * 5.0;
      sparks.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.6,
        gravity: 0.075,
        drag: 0.982,
        life: 1,
        decay: 0.013 + Math.random() * 0.012,
        radius: 1.8 + Math.random() * 2.4,
        color: palette[Math.floor(Math.random() * palette.length)]
      });
    }
  };

  requestAnimationFrame(() => {
    badge.style.opacity = "1";
    badge.style.transform = "translate(-50%,-50%) scale(1)";
  });

  const w = () => window.innerWidth;
  const h = () => window.innerHeight;
  launchBurst(w() * 0.22, h() * 0.30, 42);
  launchBurst(w() * 0.78, h() * 0.28, 42);

  const burstTimers = [
    setTimeout(() => launchBurst(w() * 0.5, h() * 0.25, 56), 700),
    setTimeout(() => launchBurst(w() * 0.30, h() * 0.46, 40), 1450),
    setTimeout(() => launchBurst(w() * 0.70, h() * 0.44, 40), 2150),
    setTimeout(() => launchBurst(w() * 0.5, h() * 0.36, 50), 2950)
  ];

  const startMs = performance.now();
  const durationMs = 6400;
  let rafId = 0;
  let cleanedUp = false;

  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    cancelAnimationFrame(rafId);
    burstTimers.forEach(clearTimeout);
    window.removeEventListener("resize", resize);
    wrapper.remove();
  };

  const tick = (now) => {
    const elapsed = now - startMs;
    ctx.clearRect(0, 0, w(), h());

    for (const r of ribbons) {
      r.x += r.vx + Math.sin(elapsed * 0.004 + r.rot) * 0.45;
      r.y += r.vy;
      r.rot += r.vRot;
      if (elapsed > durationMs - 1400) {
        r.alpha = Math.max(0, r.alpha - 0.025);
      }
      ctx.save();
      ctx.globalAlpha = r.alpha;
      ctx.translate(r.x, r.y);
      ctx.rotate(r.rot);
      ctx.fillStyle = r.color;
      ctx.fillRect(-r.w / 2, -r.h / 2, r.w, r.h);
      ctx.restore();
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx;
      s.y += s.vy;
      s.vx *= s.drag;
      s.vy = s.vy * s.drag + s.gravity;
      s.life -= s.decay;
      if (s.life <= 0) {
        sparks.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fillStyle = s.color;
      ctx.shadowColor = s.color;
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.restore();
    }

    if (elapsed >= durationMs - 900) {
      wrapper.style.opacity = "0";
      badge.style.opacity = "0";
    }

    if (elapsed < durationMs) {
      rafId = requestAnimationFrame(tick);
    } else {
      cleanup();
    }
  };

  rafId = requestAnimationFrame(tick);
  setTimeout(cleanup, durationMs + 1100);
}

// ========================================
// COMMON HELPERS
// ========================================
const $ = (selector) => document.querySelector(selector);

const money = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(Number(amount) || 0);

const escapeHTML = (value = "") =>
  String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));

const normalizeImagePaths = (rawPaths) => {
  let parsed = rawPaths;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      parsed = parsed ? [parsed] : [];
    }
  }
  return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
};

const parseCategories = (product) => {
  const raw = product?.categories ?? product?.category ?? "";
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) list = parsed;
      } catch {
        list = trimmed.split(",");
      }
    } else {
      list = trimmed.split(",");
    }
  }
  return [...new Set(list.map((c) => String(c || "").trim()).filter(Boolean))];
};

const formatCategories = (product) => {
  const cats = parseCategories(product);
  return cats.length ? cats.join(", ") : "Jewellery";
};

const imageURL = (path) => {
  if (!path) return "";
  const raw =
    typeof path === "string"
      ? path
      : path?.path || path?.name || path?.url || "";
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return encodeURI(raw);
  const cleanPath = String(raw).replace(/^\/+/, "");
  const publicUrl =
    supabase.storage.from(IMAGE_BUCKET).getPublicUrl(cleanPath)?.data?.publicUrl || "";
  return publicUrl ? encodeURI(publicUrl) : "";
};

const getStock = (product) => Math.max(0, Number(product?.stock) || 0);

function message(element, text, isError = false) {
  if (!element) return;
  element.textContent = text;
  element.style.color = isError ? "#b3261e" : "#8d5267";
}

function openModal(id) {
  const element = document.getElementById(id);
  if (element) element.hidden = false;
}

function closeModal(id) {
  const element = document.getElementById(id);
  if (element) element.hidden = true;
}

function openPolicyModal(policyKey) {
  const policy = POLICIES[policyKey];
  if (!policy) return;
  const modal = document.getElementById("policyModal");
  const title = $("#policyModalTitle");
  const body = $("#policyModalBody");
  if (title) title.textContent = policy.title;
  if (body) body.innerHTML = policy.html;
  if (modal) {
    modal.style.zIndex = "1200";
    document.body.appendChild(modal);
    modal.hidden = false;
  }
}

function mountCartPolicyLinks() {
  const overlay = document.getElementById("cartOverlay");
  if (!overlay || document.getElementById("cartPolicyFooter")) return;

  const drawer =
    overlay.querySelector(".cart-drawer, .modal-card, .drawer, [role='dialog']") ||
    overlay.firstElementChild;
  if (!drawer) return;

  const bar = document.createElement("div");
  bar.id = "cartPolicyFooter";
  bar.style.cssText = [
    "margin-top:14px",
    "padding-top:12px",
    "border-top:1px solid rgba(141,82,103,0.18)",
    "display:flex",
    "flex-wrap:wrap",
    "align-items:center",
    "justify-content:center",
    "gap:10px 18px",
    "font-size:12px"
  ].join(";");

  bar.innerHTML = `
    <button type="button" data-policy="shipping" style="background:none;border:none;padding:0;color:#8d5267;text-decoration:underline;cursor:pointer;font:inherit;">Shipping Info</button>
    <span aria-hidden="true" style="color:rgba(141,82,103,0.45);">·</span>
    <button type="button" data-policy="returns" style="background:none;border:none;padding:0;color:#8d5267;text-decoration:underline;cursor:pointer;font:inherit;">Handmade Return &amp; Damage Policy</button>
  `;

  drawer.appendChild(bar);
}

function updateContactLinks() {
  const heroLink = $("#whatsappLink");
  const footerLink = $("#footerWhatsapp");
  const emailLink = $("#footerEmail");
  if (heroLink) heroLink.href = `https://wa.me/${SHOP_WHATSAPP}`;
  if (footerLink) footerLink.href = `https://wa.me/${SHOP_WHATSAPP}`;
  if (emailLink) emailLink.href = `mailto:${SHOP_EMAIL}`;
}

function formatDate(value) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

// ========================================
// MULTI-CATEGORY DROPDOWN SELECTOR
// ========================================
function getCategoryOptionsList(extraCategories = []) {
  const existingCheckboxes = Array.from(
    document.querySelectorAll('#productForm input[name="categories"]')
  ).map((el) => el.value);

  const storeCategories = products.flatMap((p) => parseCategories(p));
  const sellerCategories = (window._sellerProducts || []).flatMap((p) => parseCategories(p));

  return [
    ...new Set([
      ...DEFAULT_CATEGORY_OPTIONS,
      ...existingCheckboxes,
      ...storeCategories,
      ...sellerCategories,
      ...extraCategories
    ].map((c) => String(c || "").trim()).filter(Boolean))
  ];
}

function mountCategoryDropdownSelector(extraCategories = []) {
  const form = $("#productForm");
  if (!form) return;

  const host = $("#categoryCheckboxList");
  const container =
    document.getElementById("categoryDropdownPicker") ||
    (host ? host.parentElement : null);
  if (!container) return;

  const options = getCategoryOptionsList(extraCategories);
  const currentSelected = new Set([
    ...selectedFormCategories,
    ...Array.from(form.querySelectorAll('input[name="categories"]:checked')).map((el) => el.value)
  ]);
  selectedFormCategories = currentSelected;

  container.id = "categoryDropdownPicker";
  container.style.position = "relative";
  container.innerHTML = `
    <button
      type="button"
      id="categoryDropdownToggle"
      aria-expanded="false"
      style="width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 13px;background:#fff;border:1px solid #eadfe0;border-radius:8px;color:#292326;font-size:12px;cursor:pointer;text-align:left;"
    >
      <span id="categoryDropdownLabel" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">Choose category (1 or more)</span>
      <span aria-hidden="true" style="color:#8d5267;font-size:11px;flex-shrink:0;">▾</span>
    </button>
    <div
      id="categoryDropdownMenu"
      hidden
      style="position:absolute;left:0;right:0;top:calc(100% + 6px);z-index:50;background:#fff;border:1px solid #eadfe0;border-radius:10px;box-shadow:0 14px 32px rgba(52,38,45,0.16);padding:8px;max-height:240px;overflow-y:auto;"
    >
      ${options
        .map((cat) => {
          const checked = selectedFormCategories.has(cat);
          return `
            <button
              type="button"
              data-cat-option="${escapeHTML(cat)}"
              aria-pressed="${checked ? "true" : "false"}"
              style="width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 11px;border:0;border-radius:7px;background:${checked ? "#f3e7e9" : "transparent"};color:${checked ? "#65384b" : "#292326"};font-size:12px;font-weight:${checked ? "600" : "400"};cursor:pointer;text-align:left;"
            >
              <span>${escapeHTML(cat)}</span>
              <span style="color:#8d5267;font-weight:700;">${checked ? "✓" : ""}</span>
            </button>
          `;
        })
        .join("")}
    </div>
  `;

  updateSelectedCategoriesSummary();
}

function getSelectedFormCategories() {
  return [...selectedFormCategories];
}

function setSelectedFormCategories(values = []) {
  const cleanList = (Array.isArray(values) ? values : [values])
    .map((v) => String(v || "").trim())
    .filter(Boolean);
  selectedFormCategories = new Set(cleanList);
  mountCategoryDropdownSelector(cleanList);
}

function updateSelectedCategoriesSummary() {
  const list = getSelectedFormCategories();
  const label = $("#categoryDropdownLabel");
  if (label) {
    label.textContent = list.length ? list.join(", ") : "Choose category (1 or more)";
  }
  const summary = $("#selectedCategoriesSummary");
  if (summary) {
    summary.textContent = list.length ? `Selected: ${list.join(", ")}` : "Selected: None";
  }
}

// ========================================
// SELLER PUSH NOTIFICATIONS
// ========================================
function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  return Uint8Array.from(rawData, (char) => char.charCodeAt(0));
}

async function enableSellerPushNotifications() {
  await verifySeller();
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    throw new Error("Push notifications are not supported.");
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("Notification permission was not granted.");
  }
  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
    });
  }
  const { error } = await supabase
    .from("push_subscriptions")
    .upsert(
      {
        user_id: SELLER_USER_ID,
        endpoint: subscription.endpoint,
        subscription: subscription.toJSON()
      },
      { onConflict: "endpoint" }
    );
  if (error) throw error;
  return "Seller notifications enabled successfully!";
}

// ========================================
// BASIC PAGE SETUP
// ========================================
function setupBasicPage() {
  if ($("#year")) {
    $("#year").textContent = new Date().getFullYear();
  }
  updateContactLinks();
  mountCartPolicyLinks();
  mountCategoryDropdownSelector();

  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-policy]");
    if (button) {
      openPolicyModal(button.dataset.policy);
      return;
    }

    const toggle = event.target.closest("#categoryDropdownToggle");
    const menu = $("#categoryDropdownMenu");
    if (toggle && menu) {
      const willOpen = menu.hidden;
      menu.hidden = !willOpen;
      toggle.setAttribute("aria-expanded", String(willOpen));
      return;
    }

    const catOption = event.target.closest("[data-cat-option]");
    if (catOption) {
      const cat = catOption.dataset.catOption;
      if (selectedFormCategories.has(cat)) {
        selectedFormCategories.delete(cat);
      } else {
        selectedFormCategories.add(cat);
      }
      mountCategoryDropdownSelector();
      const reopenedMenu = $("#categoryDropdownMenu");
      const reopenedToggle = $("#categoryDropdownToggle");
      if (reopenedMenu && reopenedToggle) {
        reopenedMenu.hidden = false;
        reopenedToggle.setAttribute("aria-expanded", "true");
      }
      return;
    }

    if (menu && !menu.hidden && !event.target.closest("#categoryDropdownPicker")) {
      menu.hidden = true;
      $("#categoryDropdownToggle")?.setAttribute("aria-expanded", "false");
    }
  });

  $("#sellerOpen")?.addEventListener("click", openSeller);
  $("#footerSeller")?.addEventListener("click", openSeller);

  $("#cartOpen")?.addEventListener("click", () => {
    mountCartPolicyLinks();
    message($("#cartEnquiryMessage"), "");
    renderCart();
    openModal("cartOverlay");
  });

  $("#sendOrderWhatsapp")?.addEventListener("click", sendOrderListOnWhatsApp);

  $("#menuToggle")?.addEventListener("click", () => {
    $(".main-nav")?.classList.toggle("open");
  });
  document.querySelectorAll(".main-nav a").forEach((link) => {
    link.addEventListener("click", () => {
      $(".main-nav")?.classList.remove("open");
    });
  });

  document.querySelectorAll("[data-close]").forEach((button) => {
    button.addEventListener("click", () => {
      closeModal(button.dataset.close);
    });
  });

  ["cartOverlay", "sellerModal", "policyModal"].forEach((id) => {
    document.getElementById(id)?.addEventListener("click", (event) => {
      if (event.target.id === id) closeModal(id);
    });
  });

  $("#searchInput")?.addEventListener("input", renderProducts);
  $("#categoryFilter")?.addEventListener("change", renderProducts);
  $("#sortFilter")?.addEventListener("change", renderProducts);

  $("#sellerLoginForm")?.addEventListener("submit", sellerLogin);
  $("#forgotPassword")?.addEventListener("click", resetPassword);
  $("#sellerLogout")?.addEventListener("click", sellerLogout);

  $("#enableNotifications")?.addEventListener("click", async () => {
    const button = $("#enableNotifications");
    const status = $("#notificationMessage");
    if (button) button.disabled = true;
    if (status) status.textContent = "Enabling notifications...";
    try {
      const result = await enableSellerPushNotifications();
      if (status) status.textContent = result;
    } catch (error) {
      console.error(error);
      if (status) status.textContent = error.message || "Unable to enable notifications.";
    } finally {
      if (button) button.disabled = false;
    }
  });

  $("#productForm")?.addEventListener("submit", saveProduct);
  $("#cancelEdit")?.addEventListener("click", clearProductForm);
  $("#replaceAllImagesBtn")?.addEventListener("click", () => {
    editingKeptPaths = [];
    renderExistingImagesEditor();
  });

  $("#existingImagesList")?.addEventListener("click", (event) => {
    const removeBtn = event.target.closest("[data-remove-image]");
    if (!removeBtn) return;
    const idx = Number(removeBtn.dataset.removeImage);
    if (!Number.isNaN(idx)) {
      editingKeptPaths.splice(idx, 1);
      renderExistingImagesEditor();
    }
  });

  document.querySelectorAll("[data-tab]").forEach((button) => {
    button.addEventListener("click", () => {
      switchTab(button.dataset.tab);
    });
  });

  $("#viewerClose")?.addEventListener("click", closeViewer);
  $("#viewerPrev")?.addEventListener("click", () => moveViewer(-1));
  $("#viewerNext")?.addEventListener("click", () => moveViewer(1));
  $("#imageViewer")?.addEventListener("click", (event) => {
    if (event.target.id === "imageViewer") closeViewer();
  });

  document.addEventListener("keydown", (event) => {
    const menu = $("#categoryDropdownMenu");
    if (event.key === "Escape" && menu && !menu.hidden) {
      menu.hidden = true;
      $("#categoryDropdownToggle")?.setAttribute("aria-expanded", "false");
      return;
    }
    const viewer = $("#imageViewer");
    if (!viewer || viewer.hidden) return;
    if (event.key === "Escape") closeViewer();
    if (event.key === "ArrowLeft") moveViewer(-1);
    if (event.key === "ArrowRight") moveViewer(1);
  });

  $("#productGrid")?.addEventListener("click", (event) => {
    const addButton = event.target.closest("[data-add]");
    if (addButton) {
      addToCart(addButton.dataset.add);
      return;
    }
    const photo = event.target.closest("[data-view]");
    if (photo) {
      const product = products.find((item) => String(item.id) === String(photo.dataset.view));
      if (product) openViewer(product);
    }
  });

  $("#cartItems")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-cart-action]");
    if (!button) return;
    const id = button.dataset.id;
    const action = button.dataset.cartAction;
    const product = products.find((item) => String(item.id) === String(id));
    const maxStock = getStock(product);

    if (action === "remove") {
      cart = cart.filter((item) => String(item.id) !== String(id));
    } else {
      const item = cart.find((entry) => String(entry.id) === String(id));
      if (item) {
        if (action === "increase") {
          if (item.quantity >= maxStock) {
            message($("#cartEnquiryMessage"), `Only ${maxStock} left in stock.`, true);
            return;
          }
          item.quantity++;
        } else {
          item.quantity--;
          if (item.quantity <= 0) {
            cart = cart.filter((entry) => String(entry.id) !== String(id));
          }
        }
      }
    }
    message($("#cartEnquiryMessage"), "");
    renderCart();
  });

  $("#sellerProducts")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-product-action]");
    if (!button) return;
    const id = button.dataset.id;
    const action = button.dataset.productAction;
    if (action === "edit") editProduct(id);
    if (action === "delete") deleteProduct(id);
  });

  $("#sellerOrders")?.addEventListener("change", updateOrderStatus);
}

// ========================================
// CUSTOMER PRODUCTS
// ========================================
async function loadProducts() {
  const grid = $("#productGrid");
  if (!supabaseConfigured) {
    if (grid) {
      grid.innerHTML = `<div class="empty-state"><p>Website setup is not complete yet.</p><p>Please connect Supabase.</p></div>`;
    }
    return;
  }

  const { data, error } = await supabase
    .from("products")
    .select("*")
    .eq("active", true)
    .order("created_at", { ascending: false });

  if (error) {
    console.error(error);
    if (grid) {
      grid.innerHTML = `<div class="empty-state">Unable to load products.</div>`;
    }
    return;
  }

  products = data || [];
  renderCategories();
  renderProducts();
  renderCart();
  mountCategoryDropdownSelector();
}

function renderCategories() {
  const select = $("#categoryFilter");
  if (!select) return;
  const previous = select.value;
  const categories = [
    ...new Set(products.flatMap((p) => parseCategories(p)))
  ].sort((a, b) => a.localeCompare(b));

  select.innerHTML =
    '<option value="">All categories</option>' +
    categories
      .map((category) => `<option value="${escapeHTML(category)}">${escapeHTML(category)}</option>`)
      .join("");
  if (categories.includes(previous)) {
    select.value = previous;
  }
}

function renderProducts() {
  const grid = $("#productGrid");
  if (!grid) return;

  const search = ($("#searchInput")?.value || "").trim().toLowerCase();
  const category = $("#categoryFilter")?.value || "";
  const sort = $("#sortFilter")?.value || "newest";

  let filtered = products.filter((product) => {
    const productCats = parseCategories(product);
    const searchable = `${product.name} ${product.description || ""} ${productCats.join(" ")}`.toLowerCase();
    const matchesCategory = !category || productCats.includes(category);
    return searchable.includes(search) && matchesCategory;
  });

  if (sort === "low") filtered.sort((a, b) => Number(a.price) - Number(b.price));
  if (sort === "high") filtered.sort((a, b) => Number(b.price) - Number(a.price));
  if (sort === "newest") filtered.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  if (!filtered.length) {
    grid.innerHTML = `<div class="empty-state">No jewellery found.</div>`;
    return;
  }

  grid.innerHTML = filtered
    .map((product) => {
      const paths = normalizeImagePaths(product.image_paths);
      const photo = paths.length ? imageURL(paths[0]) : "";
      const stock = getStock(product);
      const outOfStock = stock <= 0;

      return `
        <article class="product-card">
          <div class="product-photo" data-view="${escapeHTML(product.id)}">
            ${
              photo
                ? `<img src="${escapeHTML(photo)}" alt="${escapeHTML(product.name)}" loading="lazy" decoding="async">`
                : `<div class="photo-placeholder">T</div>`
            }
          </div>
          <div class="product-info">
            <span class="product-category">
              ${escapeHTML(formatCategories(product))} · ${outOfStock ? "Out of stock" : `${stock} in stock`}
            </span>
            <h3>${escapeHTML(product.name)}</h3>
            <p class="product-description">${escapeHTML(product.description || "")}</p>
            <div class="product-bottom">
              <span class="price">${money(product.price)}</span>
              <button class="add-button" data-add="${escapeHTML(product.id)}" type="button" ${outOfStock ? "disabled" : ""}>
                ${outOfStock ? "Sold out" : "Add to bag +"}
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

// ========================================
// SHOPPING CART & WHATSAPP ORDER LIST
// ========================================
function addToCart(id) {
  const product = products.find((item) => String(item.id) === String(id));
  if (!product) return;
  const stock = getStock(product);
  if (stock <= 0) {
    if ($("#shopMessage")) $("#shopMessage").textContent = `${product.name} is currently out of stock.`;
    return;
  }
  const existing = cart.find((item) => String(item.id) === String(id));
  if (existing) {
    if (existing.quantity >= stock) {
      if ($("#shopMessage")) $("#shopMessage").textContent = `Only ${stock} of ${product.name} available in stock.`;
      return;
    }
    existing.quantity++;
  } else {
    cart.push({ id, quantity: 1 });
  }
  renderCart();
  if ($("#shopMessage")) $("#shopMessage").textContent = `${product.name} added to your shopping bag.`;
}

function cartTotal() {
  return cart.reduce((total, item) => {
    const product = products.find((p) => String(p.id) === String(item.id));
    return total + (product ? Number(product.price) * item.quantity : 0);
  }, 0);
}

function renderCart() {
  const container = $("#cartItems");
  if (!container) return;

  cart = cart
    .map((item) => {
      const product = products.find((p) => String(p.id) === String(item.id));
      if (!product) return null;
      const maxStock = getStock(product);
      if (maxStock <= 0) return null;
      return { ...item, quantity: Math.min(item.quantity, maxStock) };
    })
    .filter(Boolean);

  if (!cart.length) {
    container.innerHTML = `<div class="empty-state">Your shopping bag is empty.</div>`;
  } else {
    container.innerHTML = cart
      .map((item) => {
        const product = products.find((p) => String(p.id) === String(item.id));
        const paths = normalizeImagePaths(product.image_paths);
        const photo = paths.length ? imageURL(paths[0]) : "";
        return `
          <div class="cart-row">
            ${photo ? `<img class="cart-thumb" src="${escapeHTML(photo)}" alt="${escapeHTML(product.name)}">` : `<div class="photo-placeholder cart-thumb">T</div>`}
            <div>
              <h4>${escapeHTML(product.name)}</h4>
              <small>${money(product.price)} · ${getStock(product)} left</small>
              <div class="quantity-controls">
                <button type="button" data-cart-action="decrease" data-id="${escapeHTML(item.id)}">-</button>
                <span>${item.quantity}</span>
                <button type="button" data-cart-action="increase" data-id="${escapeHTML(item.id)}">+</button>
              </div>
            </div>
            <button class="remove-item" type="button" data-cart-action="remove" data-id="${escapeHTML(item.id)}">×</button>
          </div>
        `;
      })
      .join("");
  }

  const total = money(cartTotal());
  if ($("#cartTotal")) $("#cartTotal").textContent = total;
  if ($("#cartCount")) $("#cartCount").textContent = cart.reduce((sum, item) => sum + item.quantity, 0);
}

function sendOrderListOnWhatsApp() {
  const statusEl = $("#cartEnquiryMessage");
  if (!cart.length) {
    message(statusEl, "Your shopping bag is empty.", true);
    return;
  }

  const customerName = ($("#enquiryName")?.value || "").trim();
  const customerPhone = ($("#enquiryPhone")?.value || "").trim();
  const customerAddress = ($("#enquiryAddress")?.value || "").trim();

  if (!customerName || !customerPhone || !customerAddress) {
    message(statusEl, "Please enter your name, phone number, and delivery address.", true);
    return;
  }

  const lines = cart
    .map((item, index) => {
      const product = products.find((p) => String(p.id) === String(item.id));
      if (!product) return null;

      const quantity = Number(item.quantity) || 1;
      const unitPrice = Number(product.price) || 0;
      const lineTotal = unitPrice * quantity;
      const paths = normalizeImagePaths(product.image_paths);
      const photoUrls = paths.map(imageURL).filter(Boolean);

      const details = [
        `${index + 1}. ${product.name} x ${quantity} (${money(lineTotal)})`,
        `Categories: ${formatCategories(product)}`,
        `Product ID: ${product.id}`,
        `Photo: ${photoUrls.length ? photoUrls[0] : "Not available"}`
      ];
      return details.join("\n");
    })
    .filter(Boolean);

  const text = [
    `Hi ${SHOP_PAYEE_NAME}, I would like to enquire about ordering these items:`,
    "",
    ...lines,
    "",
    `Items subtotal: ${money(cartTotal())}`,
    "Shipping: To be calculated on WhatsApp based on my location.",
    `Name: ${customerName}`,
    `Phone: ${customerPhone}`,
    `Delivery address: ${customerAddress}`
  ].join("\n");

  const url = `https://wa.me/${SHOP_WHATSAPP}?text=${encodeURIComponent(text)}`;
  message(statusEl, "Opening WhatsApp with your order details...");

  const opened = window.open(url, "_blank", "noopener");
  if (!opened) {
    window.location.href = url;
  }
}

// ========================================
// SELLER LOGIN AND AUTHENTICATION
// ========================================
async function verifySeller() {
  if (!supabaseConfigured || SELLER_USER_ID.startsWith("YOUR")) {
    throw new Error("Seller configuration is incomplete.");
  }
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user || user.id !== SELLER_USER_ID) {
    throw new Error("You are not authorised.");
  }
  return user;
}

async function openSeller() {
  openModal("sellerModal");
  if (!supabaseConfigured) {
    message($("#loginMessage"), "Please connect Supabase first.", true);
    return;
  }
  const { data: { user } } = await supabase.auth.getUser();
  if (user && user.id === SELLER_USER_ID) {
    await showSellerDashboard();
  } else {
    $("#sellerLoginPanel").hidden = false;
    $("#sellerDashboard").hidden = true;
  }
}

async function sellerLogin(event) {
  event.preventDefault();
  const loginForm = event.currentTarget;
  if (!supabaseConfigured) {
    message($("#loginMessage"), "Seller setup is incomplete.", true);
    return;
  }
  const formData = new FormData(loginForm);
  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");
  const button = loginForm.querySelector('button[type="submit"]');
  const originalText = button?.textContent || "Sign in securely";

  if (button) {
    button.disabled = true;
    button.textContent = "Signing in...";
  }
  message($("#loginMessage"), "Signing in...");

  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (!data.user || data.user.id !== SELLER_USER_ID) {
      await supabase.auth.signOut();
      throw new Error("This account is not authorised to manage this shop.");
    }
    loginForm.reset();
    await showSellerDashboard();
  } catch (error) {
    console.error("Seller login error:", error);
    message($("#loginMessage"), error.message || "Login failed.", true);
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = originalText;
    }
  }
}

async function resetPassword() {
  const email = $("#sellerLoginForm")?.elements.email?.value.trim();
  if (!email) {
    message($("#loginMessage"), "Enter your seller email first.", true);
    return;
  }
  const { error } = await supabase.auth.resetPasswordForEmail(email);
  message(
    $("#loginMessage"),
    error ? "Unable to send reset email." : "If recovery is enabled, a reset email will be sent.",
    Boolean(error)
  );
}

async function sellerLogout() {
  await supabase.auth.signOut();
  if ($("#sellerLoginPanel")) $("#sellerLoginPanel").hidden = false;
  if ($("#sellerDashboard")) $("#sellerDashboard").hidden = true;
  message($("#loginMessage"), "You have signed out.");
}

async function showSellerDashboard() {
  $("#sellerLoginPanel").hidden = true;
  $("#sellerDashboard").hidden = false;
  mountCategoryDropdownSelector();
  switchTab("productsTab");
  await Promise.all([
    loadUniqueVisitorCount(),
    loadSellerProducts(),
    loadSellerOrders()
  ]);
}

function switchTab(tabId) {
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.hidden = panel.id !== tabId;
  });
  document.querySelectorAll("[data-tab]").forEach((button) => {
    button.classList.toggle("active", button.dataset.tab === tabId);
  });
  if (tabId === "ordersTab") loadSellerOrders();
}

// ========================================
// SELLER PRODUCT MANAGEMENT
// ========================================
async function loadSellerProducts() {
  try {
    await verifySeller();
    const { data, error } = await supabase
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw error;
    window._sellerProducts = data || [];
    renderSellerProducts();
    mountCategoryDropdownSelector();
  } catch (error) {
    console.error(error);
    if ($("#sellerProducts")) $("#sellerProducts").textContent = "Unable to load seller products.";
  }
}

function renderSellerProducts() {
  const container = $("#sellerProducts");
  if (!container) return;
  const list = window._sellerProducts || [];
  if (!list.length) {
    container.innerHTML = `<div class="empty-state">No products added yet.</div>`;
    return;
  }
  container.innerHTML = list
    .map((product) => {
      const paths = normalizeImagePaths(product.image_paths);
      const photo = paths.length ? imageURL(paths[0]) : "";
      const stock = getStock(product);
      return `
        <div class="seller-item">
          ${photo ? `<img src="${escapeHTML(photo)}" alt="${escapeHTML(product.name)}">` : `<div class="photo-placeholder" style="width:52px;height:52px;font-size:20px;">T</div>`}
          <div class="seller-item-info">
            <strong>${escapeHTML(product.name)}</strong>
            <small>${money(product.price)} · Stock: ${stock} · ${escapeHTML(formatCategories(product))} · ${paths.length} photo(s) · ${product.active ? "Active" : "Hidden"}</small>
          </div>
          <div class="seller-item-actions">
            <button type="button" data-product-action="edit" data-id="${escapeHTML(product.id)}">Edit</button>
            <button type="button" data-product-action="delete" data-id="${escapeHTML(product.id)}">Delete</button>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderExistingImagesEditor() {
  const box = $("#existingImagesBox");
  const list = $("#existingImagesList");
  if (!box || !list) return;

  const isEditing = Boolean($("#productForm")?.elements.id.value);
  if (!isEditing) {
    box.hidden = true;
    list.innerHTML = "";
    return;
  }

  box.hidden = false;
  if (!editingKeptPaths.length) {
    list.innerHTML = `<small class="field-hint">All existing photos marked for removal. Upload new photos below (up to 5).</small>`;
    return;
  }

  list.innerHTML = editingKeptPaths
    .map((path, idx) => {
      const url = imageURL(path);
      return `
        <div class="existing-image-thumb">
          <img src="${escapeHTML(url)}" alt="Product photo ${idx + 1}">
          <button type="button" class="remove-existing-image" data-remove-image="${idx}" title="Remove photo" aria-label="Remove photo">×</button>
        </div>
      `;
    })
    .join("");
}

function editProduct(id) {
  const product = (window._sellerProducts || []).find((item) => String(item.id) === String(id));
  if (!product) return;
  const form = $("#productForm");
  if (!form) return;

  form.elements.id.value = product.id;
  form.elements.name.value = product.name || "";
  form.elements.description.value = product.description || "";
  form.elements.price.value = product.price ?? "";
  form.elements.stock.value = getStock(product);
  form.elements.images.value = "";

  setSelectedFormCategories(parseCategories(product));

  editingOriginalPaths = normalizeImagePaths(product.image_paths);
  editingKeptPaths = [...editingOriginalPaths];
  renderExistingImagesEditor();

  $("#productFormTitle").textContent = "Edit product";
  message($("#productMessage"), `Editing ${product.name} — update any details, categories, or photos below.`);
  $("#productsTab")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function clearProductForm() {
  const form = $("#productForm");
  if (!form) return;
  form.reset();
  form.elements.id.value = "";
  form.elements.stock.value = "1";
  setSelectedFormCategories([]);
  editingOriginalPaths = [];
  editingKeptPaths = [];
  renderExistingImagesEditor();
  $("#productFormTitle").textContent = "Add a product";
  message($("#productMessage"), "");
}

async function saveProduct(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  try {
    const user = await verifySeller();
    const formData = new FormData(form);
    const id = String(formData.get("id") || "");
    const name = String(formData.get("name") || "").trim();
    const description = String(formData.get("description") || "").trim();
    const selectedCategories = getSelectedFormCategories();
    const price = Number(formData.get("price"));
    const stock = Number(formData.get("stock"));
    const files = Array.from(form.elements.images.files || []);

    if (!name || !selectedCategories.length || !Number.isFinite(price) || price < 0 || !Number.isInteger(stock) || stock < 0) {
      throw new Error("Enter a valid product name, at least one category, price, and stock.");
    }
    if (files.length > 5) throw new Error("You can upload up to 5 images.");
    if (files.some((file) => file.size > 5 * 1024 * 1024)) throw new Error("Each image must be 5 MB or smaller.");

    const isImageFile = (file) => {
      if (file.type && file.type.startsWith("image/")) return true;
      if (/\.(jpe?g|png|webp|gif|heic|heif|avif|bmp)$/i.test(file.name || "")) return true;
      return !file.type && !/\.[a-z0-9]{2,5}$/i.test(file.name || "");
    };
    if (files.some((file) => !isImageFile(file))) {
      throw new Error("Please select image files only.");
    }

    const basePaths = id ? [...editingKeptPaths] : [];
    if (basePaths.length + files.length > 5) {
      throw new Error(`A product can have at most 5 images total (currently ${basePaths.length} kept + ${files.length} new).`);
    }

    if (button) {
      button.disabled = true;
      button.textContent = "Saving...";
    }

    const uploadedPaths = [];
    for (const file of files) {
      const safeName = (file.name || "photo.jpg").replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${user.id}/${crypto.randomUUID()}-${safeName}`;
      const contentType = file.type && file.type.startsWith("image/") ? file.type : "image/jpeg";
      const { error } = await supabase.storage
        .from(IMAGE_BUCKET)
        .upload(path, file, { upsert: false, contentType });
      if (error) throw error;
      uploadedPaths.push(path);
    }

    const finalImagePaths = [...basePaths, ...uploadedPaths];
    const productData = {
      name,
      description,
      price,
      stock,
      category: selectedCategories.join(", "),
      categories: selectedCategories,
      image_paths: finalImagePaths,
      active: true
    };

    let result = id
      ? await supabase.from("products").update(productData).eq("id", id)
      : await supabase.from("products").insert(productData);

    if (result.error && /categories/i.test(result.error.message || "")) {
      const { categories, ...fallbackData } = productData;
      result = id
        ? await supabase.from("products").update(fallbackData).eq("id", id)
        : await supabase.from("products").insert(fallbackData);
    }

    if (result.error) throw result.error;

    if (id) {
      const removedPaths = editingOriginalPaths.filter((p) => !editingKeptPaths.includes(p));
      const storageKeys = removedPaths
        .map((p) => (typeof p === "string" ? p : p?.path || ""))
        .filter((p) => p && !/^https?:\/\//i.test(p));
      if (storageKeys.length) {
        await supabase.storage.from(IMAGE_BUCKET).remove(storageKeys).catch(console.error);
      }
    }

    clearProductForm();
    message($("#productMessage"), "Product saved successfully!");
    await Promise.all([loadSellerProducts(), loadProducts()]);
  } catch (error) {
    console.error(error);
    message($("#productMessage"), error.message || "Unable to save product.", true);
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "Save product";
    }
  }
}

async function deleteProduct(id) {
  if (!confirm("Are you sure you want to delete this product?")) return;
  try {
    await verifySeller();
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) throw error;
    await Promise.all([loadSellerProducts(), loadProducts(), loadSellerOrders()]);
    message($("#productMessage"), "Product deleted successfully.");
  } catch (error) {
    console.error(error);
    message($("#productMessage"), error.message || "Unable to delete product.", true);
  }
}

// ========================================
// SELLER CUSTOMER ORDERS
// ========================================
async function loadSellerOrders() {
  const container = $("#sellerOrders");
  if (!container) return;
  try {
    await verifySeller();
    container.innerHTML = `<div class="empty-state">Loading customer orders...</div>`;
    const { data: orders, error: orderError } = await supabase
      .from("orders")
      .select("*, order_items()")
      .order("created_at", { ascending: false });
    if (orderError) throw orderError;

    const orderList = orders || [];
    sellerOrdersCache = orderList;
    const productIds = [
      ...new Set(orderList.flatMap((o) => (o.order_items || []).map((i) => i.product_id).filter(Boolean)))
    ];
    let productMap = {};
    if (productIds.length) {
      const { data: productData, error: productError } = await supabase
        .from("products")
        .select("id, name, image_paths, price")
        .in("id", productIds);
      if (productError) throw productError;
      productMap = Object.fromEntries((productData || []).map((p) => [p.id, p]));
    }
    renderSellerOrders(orderList, productMap);
  } catch (error) {
    console.error("Seller orders error:", error);
    container.innerHTML = `<div class="empty-state">Unable to load orders. Please refresh and try again.</div>`;
  }
}

function renderSellerOrders(orders, productMap = {}) {
  const container = $("#sellerOrders");
  if (!container) return;
  if (!orders.length) {
    container.innerHTML = `<div class="empty-state"><h3>No customer orders yet</h3><p>New orders will appear here.</p></div>`;
    return;
  }

  const statuses = ["Pending", "Confirmed", "Processing", "Shipped", "Delivered", "Cancelled"];
  container.innerHTML = orders
    .map((order) => {
      const items = order.order_items || [];
      const orderItemsHTML = items
        .map((item) => {
          const product = productMap[item.product_id] || {};
          const name = product.name || item.product_name || "Jewellery product";
          const paths = normalizeImagePaths(product.image_paths);
          const photo = paths.length ? imageURL(paths[0]) : "";
          const quantity = Number(item.quantity) || 1;
          const unitPrice = Number(item.price ?? product.price ?? 0);
          return `
            <div class="order-product-row">
              <div class="order-product-photo">
                ${photo ? `<img src="${escapeHTML(photo)}" alt="${escapeHTML(name)}">` : `<div class="photo-placeholder">T</div>`}
              </div>
              <div class="order-product-info">
                <strong>${escapeHTML(name)}</strong>
                <small>Quantity: ${quantity}</small>
                <small>Unit price: ${money(unitPrice)}</small>
                <strong>${money(unitPrice * quantity)}</strong>
              </div>
            </div>
          `;
        })
        .join("");

      const phone = String(order.phone || "").replace(/\D/g, "");
      const whatsapp = phone
        ? `<a class="plain-link order-whatsapp" href="https://wa.me/${escapeHTML(phone)}" target="_blank" rel="noopener">Contact customer on WhatsApp</a>`
        : "";

      return `
        <article class="order-card">
          <div class="order-top">
            <div>
              <span class="order-label">CUSTOMER ORDER</span>
              <h3>${escapeHTML(order.customer_name || "Customer")}</h3>
              <small>${escapeHTML(formatDate(order.created_at))}</small>
            </div>
            <strong class="order-total">${money(order.total)}</strong>
          </div>
          <div class="order-details">
            <p><strong>Order ID:</strong> ${escapeHTML(order.id)}</p>
            <p><strong>Phone:</strong> ${escapeHTML(order.phone || "Not provided")}</p>
            <p><strong>Delivery address:</strong> ${escapeHTML(order.address || "Not provided")}</p>
          </div>
          <div class="order-products">
            <h4>Products ordered</h4>
            ${orderItemsHTML || "<p>No product details available.</p>"}
          </div>
          ${whatsapp}
          <div class="order-status-section">
            <label>Update order status</label>
            <select data-order-id="${escapeHTML(order.id)}" data-previous-status="${escapeHTML(order.status || "Pending")}" aria-label="Update order status">
              ${statuses
                .map(
                  (status) =>
                    `<option value="${status}" ${String(order.status || "Pending").toLowerCase() === status.toLowerCase() ? "selected" : ""}>${status}</option>`
                )
                .join("")}
            </select>
          </div>
        </article>
      `;
    })
    .join("");
}

async function updateOrderStatus(event) {
  const select = event.target.closest("[data-order-id]");
  if (!select) return;
  const orderId = select.dataset.orderId;
  const previousStatus = select.dataset.previousStatus;
  try {
    await verifySeller();
    select.disabled = true;
    const { error } = await supabase.from("orders").update({ status: select.value }).eq("id", orderId);
    if (error) throw error;
    select.dataset.previousStatus = select.value;
    const order = sellerOrdersCache.find((item) => String(item.id) === String(orderId));
    if (order) order.status = select.value;
    message($("#productMessage"), "Order status updated successfully!");
  } catch (error) {
    console.error(error);
    alert(error.message || "Unable to update order status.");
    select.value = previousStatus || "Pending";
  } finally {
    select.disabled = false;
  }
}

// ========================================
// PRODUCT IMAGE VIEWER (INSTANT PRELOAD)
// ========================================
function preloadImageUrl(url) {
  if (!url) return Promise.resolve();
  if (preloadedViewerCache.has(url)) return preloadedViewerCache.get(url);

  const img = new Image();
  img.decoding = "async";
  img.src = url;

  const promise = (typeof img.decode === "function"
    ? img.decode().catch(() => new Promise((resolve) => {
        img.onload = resolve;
        img.onerror = resolve;
      }))
    : new Promise((resolve) => {
        img.onload = resolve;
        img.onerror = resolve;
      })
  ).then(() => url);

  preloadedViewerCache.set(url, promise);
  return promise;
}

function openViewer(product) {
  viewerImages = normalizeImagePaths(product.image_paths).map(imageURL).filter(Boolean);
  viewerIndex = 0;
  if (!viewerImages.length) return;

  viewerImages.forEach((url) => {
    preloadImageUrl(url);
  });

  updateViewer();
  openModal("imageViewer");
}

function updateViewer() {
  const image = $("#viewerImage");
  if (!image || !viewerImages.length) return;

  const targetUrl = viewerImages[viewerIndex];
  const nextUrl = viewerImages[(viewerIndex + 1) % viewerImages.length];
  const prevUrl = viewerImages[(viewerIndex - 1 + viewerImages.length) % viewerImages.length];

  preloadImageUrl(nextUrl);
  preloadImageUrl(prevUrl);

  image.classList.remove("is-loading");
  if (image.src !== targetUrl) {
    image.src = targetUrl;
  }
  if ($("#viewerCounter")) {
    $("#viewerCounter").textContent = `${viewerIndex + 1} / ${viewerImages.length}`;
  }
}

function moveViewer(direction) {
  if (!viewerImages.length) return;
  viewerIndex = (viewerIndex + direction + viewerImages.length) % viewerImages.length;
  updateViewer();
}

function closeViewer() {
  closeModal("imageViewer");
  if ($("#viewerImage")) $("#viewerImage").src = "";
  viewerImages = [];
}

// ========================================
// REAL-TIME SELLER ORDER UPDATES
// ========================================
async function enableSellerRealtimeOrders() {
  await verifySeller();
  if (sellerOrderChannel) return;
  sellerOrderChannel = supabase
    .channel("tanisha-seller-orders")
    .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => {
      if ($("#sellerDashboard") && !$("#sellerDashboard").hidden) {
        loadSellerOrders();
      }
    })
    .subscribe();
}

function disableSellerRealtimeOrders() {
  if (sellerOrderChannel) {
    supabase.removeChannel(sellerOrderChannel);
    sellerOrderChannel = null;
  }
}

// ========================================
// WEBSITE INITIALIZATION
// ========================================
window.addEventListener("load", async () => {
  if ("serviceWorker" in navigator) {
    try {
      await navigator.serviceWorker.register("./sw.js");
    } catch (error) {
      console.error("Service worker registration failed:", error);
    }
  }

  setupBasicPage();
  triggerNewYearCelebrationOnOpen();

  if (supabaseConfigured) {
    trackUniqueVisitor();
    loadProducts();
    supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        disableSellerRealtimeOrders();
        if ($("#sellerDashboard")) {
          $("#sellerLoginPanel").hidden = false;
          $("#sellerDashboard").hidden = true;
        }
      }
      if (event === "SIGNED_IN" && session?.user?.id === SELLER_USER_ID) {
        enableSellerRealtimeOrders().catch(console.error);
      }
    });
  } else {
    const grid = $("#productGrid");
    if (grid) {
      grid.innerHTML = `<div class="empty-state"><p>Welcome to Tanisha Silk Thread Jewellery!</p><p>Our collection will appear here once the shop is connected.</p></div>`;
    }
  }
});
