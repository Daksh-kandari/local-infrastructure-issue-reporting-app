// Groundwork — vanilla JS frontend. No build step: the browser runs this file as-is.

const CATEGORIES = [
  { id: "road", label: "Pothole / Road", short: "ROAD", color: "#FF6FB2" },
  { id: "electric", label: "Streetlight / Electrical", short: "ELEC", color: "#E63946" },
  { id: "water", label: "Water Main / Leak", short: "H2O", color: "#2E9BFF" },
  { id: "sewer", label: "Sewer / Drainage", short: "STORM", color: "#2FBF71" },
  { id: "gas", label: "Gas / Hazard Smell", short: "GAS", color: "#FFD23F" },
  { id: "signal", label: "Signal / Signage", short: "SIGNAL", color: "#FF8A2B" },
  { id: "other", label: "Other", short: "OTHER", color: "#C9CDD1" },
];
const catById = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES[CATEGORIES.length - 1];

const STATUSES = [
  { id: "reported", label: "Reported" },
  { id: "acknowledged", label: "Acknowledged" },
  { id: "in_progress", label: "In Progress" },
  { id: "resolved", label: "Resolved" },
];
const statusIdx = (id) => STATUSES.findIndex((s) => s.id === id);

const SEVERITIES = [
  { id: "low", label: "Low", color: "var(--chalk-muted)" },
  { id: "medium", label: "Medium", color: "var(--caution)" },
  { id: "high", label: "High", color: "var(--danger)" },
];

const STAMP_COLORS = {
  reported: "var(--chalk-muted)",
  acknowledged: "var(--caution)",
  in_progress: "var(--caution)",
  resolved: "var(--resolver)",
};

function timeAgo(ts) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  return `${Math.floor(d / 30)}mo ago`;
}
const ticketCode = (n) => `GW-${String(n).padStart(4, "0")}`;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function api(path, options = {}) {
  const res = await fetch(path, {
    method: options.method || "GET",
    headers: { "Content-Type": "application/json" },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  let data = {};
  try { data = await res.json(); } catch (e) { /* empty body */ }
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

// ---- state ----
let currentUser = null;
let tickets = [];
let filterStatus = "all";
let filterCat = "all";
let reportCategory = "road";
let reportSeverity = "medium";
let openTicketId = null;

// ---- init ----
async function init() {
  bindStaticHandlers();
  try {
    const { user } = await api("/api/auth/me");
    if (user) {
      currentUser = user;
      showApp();
    } else {
      showAuth();
    }
  } catch (e) {
    showAuth();
  }
}

function showAuth() {
  document.getElementById("authView").classList.remove("hidden");
  document.getElementById("appView").classList.add("hidden");
}

async function showApp() {
  document.getElementById("authView").classList.add("hidden");
  document.getElementById("appView").classList.remove("hidden");
  renderUserChip();
  await loadTickets();
}

function renderUserChip() {
  const rolePill = document.getElementById("userBadgeRole");
  rolePill.textContent = currentUser.role === "resolver" ? "Resolver" : "Reporter";
  rolePill.className = "role-pill" + (currentUser.role === "resolver" ? " resolver" : "");
  document.getElementById("userBadgeName").textContent = currentUser.username;
  document.getElementById("adminBtn").classList.toggle("hidden", currentUser.role !== "resolver");
}

// ---- auth handlers ----
function bindStaticHandlers() {
  document.querySelectorAll(".tab-btn[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn[data-tab]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const tab = btn.dataset.tab;
      document.getElementById("loginForm").classList.toggle("hidden", tab !== "login");
      document.getElementById("registerForm").classList.toggle("hidden", tab !== "register");
    });
  });

  document.getElementById("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const errEl = document.getElementById("loginError");
    errEl.textContent = "";
    try {
      const { user } = await api("/api/auth/login", { method: "POST", body: { username: fd.get("username"), password: fd.get("password") } });
      currentUser = user;
      await showApp();
    } catch (err) {
      errEl.textContent = err.message;
    }
  });

  document.getElementById("registerForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const errEl = document.getElementById("registerError");
    errEl.textContent = "";
    try {
      const { user } = await api("/api/auth/register", { method: "POST", body: { username: fd.get("username"), password: fd.get("password") } });
      currentUser = user;
      await showApp();
    } catch (err) {
      errEl.textContent = err.message;
    }
  });

  document.getElementById("logoutBtn").addEventListener("click", async () => {
    await api("/api/auth/logout", { method: "POST" });
    currentUser = null;
    tickets = [];
    showAuth();
  });

  document.getElementById("newReportBtn").addEventListener("click", openReportModal);
  document.getElementById("adminBtn").addEventListener("click", openAdminModal);

  document.querySelectorAll("[data-close]").forEach((btn) => {
    btn.addEventListener("click", () => closeModal(btn.dataset.close));
  });
  document.querySelectorAll(".overlay").forEach((ov) => {
    ov.addEventListener("click", (e) => { if (e.target === ov) closeModal(ov.id); });
  });

  document.getElementById("reportForm").addEventListener("submit", submitReport);

  document.querySelectorAll(".admin-tabs .tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".admin-tabs .tab-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const tab = btn.dataset.adminTab;
      document.getElementById("adminUsers").classList.toggle("hidden", tab !== "users");
      document.getElementById("adminLog").classList.toggle("hidden", tab !== "log");
      if (tab === "log") loadAuditLog();
    });
  });
}

function closeModal(id) {
  document.getElementById(id).classList.add("hidden");
  if (id === "detailModal") openTicketId = null;
}

// ---- board ----
async function loadTickets() {
  const errEl = document.getElementById("boardError");
  errEl.textContent = "";
  try {
    const data = await api("/api/tickets");
    tickets = data.tickets;
  } catch (err) {
    errEl.textContent = err.message;
  }
  renderStats();
  renderFilters();
  renderBoard();
}

function renderStats() {
  const rail = document.getElementById("statsRail");
  rail.innerHTML = STATUSES.map((s) => {
    const count = tickets.filter((t) => t.status === s.id).length;
    return `<div class="stat-cell"><div class="stat-label">${s.label}</div><div class="stat-value">${count}</div></div>`;
  }).join("");
}

function renderFilters() {
  const statusRow = document.getElementById("statusFilters");
  statusRow.innerHTML = pillHtml("all", "All statuses", filterStatus) +
    STATUSES.map((s) => pillHtml(s.id, s.label, filterStatus)).join("");
  statusRow.querySelectorAll(".pill").forEach((p) => p.addEventListener("click", () => { filterStatus = p.dataset.val; renderFilters(); renderBoard(); }));

  const catRow = document.getElementById("categoryFilters");
  catRow.innerHTML = pillHtml("all", "All categories", filterCat) +
    CATEGORIES.map((c) => pillHtml(c.id, c.label, filterCat, c.color)).join("");
  catRow.querySelectorAll(".pill").forEach((p) => p.addEventListener("click", () => { filterCat = p.dataset.val; renderFilters(); renderBoard(); }));
}

function pillHtml(val, label, active, dot) {
  const isActive = val === active;
  return `<button class="pill${isActive ? " active" : ""}" data-val="${val}">${dot ? `<span class="dot" style="background:${dot}"></span>` : ""}${esc(label)}</button>`;
}

function renderBoard() {
  const visible = tickets
    .filter((t) => filterStatus === "all" || t.status === filterStatus)
    .filter((t) => filterCat === "all" || t.category === filterCat)
    .sort((a, b) => b.createdAt - a.createdAt);

  const grid = document.getElementById("ticketsGrid");
  const empty = document.getElementById("emptyState");

  if (visible.length === 0) {
    grid.innerHTML = "";
    empty.classList.remove("hidden");
    empty.innerHTML = tickets.length > 0
      ? `<div class="empty-title">No reports match these filters</div><p class="empty-sub">Try a different status or category.</p>`
      : `<div class="empty-title">The board is clear</div><p class="empty-sub">Nothing reported yet — file the first ticket for your area.</p>`;
    return;
  }
  empty.classList.add("hidden");

  grid.innerHTML = visible.map(ticketCardHtml).join("");
  grid.querySelectorAll(".ticket-card").forEach((card) => {
    card.addEventListener("click", () => openDetailModal(card.dataset.id));
  });
}

function ticketCardHtml(t) {
  const cat = catById(t.category);
  const sev = SEVERITIES.find((s) => s.id === t.severity) || SEVERITIES[0];
  const stampColor = STAMP_COLORS[t.status];
  return `
    <button class="ticket-card" data-id="${t.id}">
      <div class="ticket-flag" style="background:${cat.color}"></div>
      <div class="ticket-body">
        <div class="ticket-top">
          <div>
            <div class="ticket-code">${ticketCode(t.number)} · ${timeAgo(t.createdAt)}</div>
            <div class="ticket-title">${esc(t.title)}</div>
          </div>
          <div class="stamp" style="border-color:${stampColor};color:${stampColor}">${STATUSES.find((s) => s.id === t.status).label.toUpperCase()}</div>
        </div>
        <div class="ticket-location">📍 ${esc(t.location)}</div>
        <div class="ticket-meta">
          <span class="cat-tag" style="color:${cat.color};background:${cat.color}22">${cat.short}</span>
          <span class="sev-tag" style="color:${sev.color}">⚠ ${sev.label.toUpperCase()}</span>
          ${t.notes && t.notes.length ? `<span class="note-count">${t.notes.length} note${t.notes.length > 1 ? "s" : ""}</span>` : ""}
        </div>
      </div>
    </button>`;
}

// ---- new report modal ----
function openReportModal() {
  document.getElementById("reportForm").reset();
  document.getElementById("reportError").textContent = "";
  reportCategory = "road";
  reportSeverity = "medium";
  renderCategoryPicker();
  renderSeverityPicker();
  document.getElementById("reportModal").classList.remove("hidden");
}

function renderCategoryPicker() {
  const el = document.getElementById("categoryPicker");
  el.innerHTML = CATEGORIES.map((c) => `
    <button type="button" class="chip${reportCategory === c.id ? " selected" : ""}" data-cat="${c.id}"
      style="${reportCategory === c.id ? `border-color:${c.color};color:${c.color}` : ""}">
      <span class="dot" style="background:${c.color}"></span>${esc(c.label)}
    </button>`).join("");
  el.querySelectorAll(".chip").forEach((chip) => chip.addEventListener("click", () => {
    reportCategory = chip.dataset.cat;
    renderCategoryPicker();
  }));
}

function renderSeverityPicker() {
  const el = document.getElementById("severityPicker");
  el.innerHTML = SEVERITIES.map((s) => `
    <button type="button" class="chip${reportSeverity === s.id ? " selected" : ""}" data-sev="${s.id}"
      style="${reportSeverity === s.id ? `border-color:${s.color};color:${s.color}` : ""}; flex:1; justify-content:center;">
      ${s.label.toUpperCase()}
    </button>`).join("");
  el.querySelectorAll(".chip").forEach((chip) => chip.addEventListener("click", () => {
    reportSeverity = chip.dataset.sev;
    renderSeverityPicker();
  }));
}

async function submitReport(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const errEl = document.getElementById("reportError");
  errEl.textContent = "";
  try {
    await api("/api/tickets", {
      method: "POST",
      body: {
        title: fd.get("title"),
        category: reportCategory,
        location: fd.get("location"),
        description: fd.get("description"),
        severity: reportSeverity,
      },
    });
    closeModal("reportModal");
    await loadTickets();
  } catch (err) {
    errEl.textContent = err.message;
  }
}

// ---- ticket detail ----
function openDetailModal(id) {
  openTicketId = id;
  renderDetailModal();
  document.getElementById("detailModal").classList.remove("hidden");
}

function renderDetailModal() {
  const t = tickets.find((x) => x.id === openTicketId);
  const inner = document.getElementById("detailModalInner");
  if (!t) { inner.innerHTML = ""; return; }

  const cat = catById(t.category);
  const sev = SEVERITIES.find((s) => s.id === t.severity) || SEVERITIES[0];
  const stampColor = STAMP_COLORS[t.status];
  const idx = statusIdx(t.status);
  const isResolved = t.status === "resolved";
  const isResolver = currentUser.role === "resolver";

  const statusTrack = `
    <div class="status-track">
      ${STATUSES.map((s, i) => `
        <div class="status-step">
          <div class="status-dot${i <= idx ? " done" : ""}"></div>
          <div class="status-label${i <= idx ? " done" : ""}">${s.label.toUpperCase()}</div>
        </div>`).join("")}
    </div>
    <div class="status-bar-bg"><div class="status-bar-fill" style="width:${(idx / (STATUSES.length - 1)) * 100}%"></div></div>`;

  const notesHtml = (t.notes && t.notes.length) ? `
    <div class="notes-block">
      <div class="notes-label">RESOLVER NOTES</div>
      ${t.notes.map((n) => `
        <div class="note-item">
          <div class="note-text">${esc(n.text)}</div>
          <div class="note-meta">${esc(n.byUsername)} · ${timeAgo(n.ts)}</div>
        </div>`).join("")}
    </div>` : "";

  const resolverControls = isResolver ? `
    <div style="margin-top:18px;margin-bottom:20px;display:flex;gap:8px;">
      <input id="noteInput" placeholder="Add a note for this ticket…" style="flex:1;margin-top:0;" />
      <button id="addNoteBtn" class="btn-ghost" style="border-radius:6px;padding:0 14px;font-family:var(--font-mono);font-size:12px;cursor:pointer;">Add</button>
    </div>
    <div style="display:flex;gap:10px;">
      ${!isResolved
        ? `<button id="advanceBtn" class="btn btn-primary" style="flex:1;">Mark as ${STATUSES[Math.min(idx + 1, STATUSES.length - 1)].label}</button>`
        : `<button id="reopenBtn" class="btn-ghost" style="flex:1;border-radius:6px;padding:12px;font-family:var(--font-display);text-transform:uppercase;letter-spacing:0.04em;font-size:14px;cursor:pointer;">↺ Reopen</button>`}
      <button id="deleteBtn" class="btn-danger-outline">🗑</button>
    </div>` : `
    <div class="lock-note">🔒 Only resolvers can update status, add notes, or remove reports.</div>`;

  inner.innerHTML = `
    <div class="modal-head">
      <div class="detail-header">${ticketCode(t.number)} · filed ${timeAgo(t.createdAt)} by ${esc(t.reporterUsername)}</div>
      <button class="icon-btn" data-close="detailModal">✕</button>
    </div>
    <div class="detail-title-row">
      <h2 class="detail-title">${esc(t.title)}</h2>
      <div class="stamp" style="border-color:${stampColor};color:${stampColor}">${STATUSES.find((s) => s.id === t.status).label.toUpperCase()}</div>
    </div>
    <div class="detail-loc">📍 ${esc(t.location)}</div>
    <div style="display:flex;gap:10px;margin-top:14px;">
      <span class="cat-tag" style="color:${cat.color};background:${cat.color}22;font-size:11px;padding:4px 10px;border-radius:4px;">${esc(cat.label)}</span>
      <span class="sev-tag" style="color:${sev.color}">⚠ ${sev.label} severity</span>
    </div>
    ${t.description ? `<p class="detail-desc">${esc(t.description)}</p>` : ""}
    ${statusTrack}
    ${notesHtml}
    ${resolverControls}
  `;

  inner.querySelector('[data-close="detailModal"]').addEventListener("click", () => closeModal("detailModal"));

  if (isResolver) {
    const addNote = async () => {
      const input = document.getElementById("noteInput");
      if (!input.value.trim()) return;
      await api(`/api/tickets/${t.id}/notes`, { method: "POST", body: { text: input.value } });
      await loadTickets();
      renderDetailModal();
    };
    document.getElementById("addNoteBtn").addEventListener("click", addNote);
    document.getElementById("noteInput").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addNote(); } });

    const advanceBtn = document.getElementById("advanceBtn");
    if (advanceBtn) advanceBtn.addEventListener("click", async () => {
      await api(`/api/tickets/${t.id}/status`, { method: "PATCH", body: { action: "advance" } });
      await loadTickets();
      renderDetailModal();
    });
    const reopenBtn = document.getElementById("reopenBtn");
    if (reopenBtn) reopenBtn.addEventListener("click", async () => {
      await api(`/api/tickets/${t.id}/status`, { method: "PATCH", body: { action: "reopen" } });
      await loadTickets();
      renderDetailModal();
    });
    document.getElementById("deleteBtn").addEventListener("click", async () => {
      if (!confirm(`Remove report ${ticketCode(t.number)}? This can't be undone.`)) return;
      await api(`/api/tickets/${t.id}`, { method: "DELETE" });
      closeModal("detailModal");
      await loadTickets();
    });
  }
}

// ---- admin ----
async function openAdminModal() {
  document.getElementById("adminModal").classList.remove("hidden");
  document.querySelectorAll(".admin-tabs .tab-btn").forEach((b) => b.classList.remove("active"));
  document.querySelector('.admin-tabs .tab-btn[data-admin-tab="users"]').classList.add("active");
  document.getElementById("adminUsers").classList.remove("hidden");
  document.getElementById("adminLog").classList.add("hidden");
  await loadAdminUsers();
}

async function loadAdminUsers() {
  const el = document.getElementById("adminUsers");
  try {
    const { users } = await api("/api/admin/users");
    const resolverCount = users.filter((u) => u.role === "resolver").length;
    el.innerHTML = users.map((u) => {
      const isOnlyResolver = u.role === "resolver" && resolverCount <= 1;
      return `
        <div class="admin-row">
          <div>
            <div class="admin-user-name">${esc(u.username)}${u.id === currentUser.id ? " (you)" : ""}</div>
            <span class="role-pill${u.role === "resolver" ? " resolver" : ""}">${u.role}</span>
          </div>
          <button class="link-btn" data-toggle-role="${u.id}" data-current-role="${u.role}" ${isOnlyResolver ? "disabled title=\"Can't remove the last resolver\"" : ""}>
            Make ${u.role === "resolver" ? "reporter" : "resolver"}
          </button>
        </div>`;
    }).join("");
    el.querySelectorAll("[data-toggle-role]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const nextRole = btn.dataset.currentRole === "resolver" ? "reporter" : "resolver";
        try {
          await api(`/api/admin/users/${btn.dataset.toggleRole}/role`, { method: "POST", body: { role: nextRole } });
          await loadAdminUsers();
        } catch (err) {
          alert(err.message);
        }
      });
    });
  } catch (err) {
    el.innerHTML = `<div class="form-error">${esc(err.message)}</div>`;
  }
}

async function loadAuditLog() {
  const el = document.getElementById("adminLog");
  try {
    const { log } = await api("/api/admin/audit-log");
    el.innerHTML = log.map((entry) => `
      <div class="admin-log-item">
        ${describeAuditEntry(entry)}
        <span class="ts">${new Date(entry.ts).toLocaleString()}</span>
      </div>`).join("") || `<div class="admin-log-item">No activity yet.</div>`;
  } catch (err) {
    el.innerHTML = `<div class="form-error">${esc(err.message)}</div>`;
  }
}

function describeAuditEntry(e) {
  switch (e.type) {
    case "user_registered": return `${esc(e.username)} created an account (${e.role})`;
    case "ticket_created": return `${esc(e.byUsername)} filed ${ticketCode(e.ticketNumber)}`;
    case "status_changed": return `${esc(e.byUsername)} moved ${ticketCode(e.ticketNumber)} from ${e.from} → ${e.to}`;
    case "note_added": return `${esc(e.byUsername)} added a note to ${ticketCode(e.ticketNumber)}`;
    case "ticket_deleted": return `${esc(e.byUsername)} deleted ${ticketCode(e.ticketNumber)} (“${esc(e.title)}”)`;
    case "role_changed": return `${esc(e.byUsername)} changed ${esc(e.targetUsername)}'s role: ${e.from} → ${e.to}`;
    default: return JSON.stringify(e);
  }
}

init();
