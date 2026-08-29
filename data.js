// Simple JSON-file persistence layer.
//
// This keeps the whole app dependency-light (no database server to install
// or configure) by keeping users, tickets, and the audit log as JSON files
// on disk, loaded once into memory and rewritten on every change. That's
// plenty for a small board used by a household, street, or building. If you
// outgrow it (many concurrent writers, need for backups/replication), swap
// this file for a real database (Postgres/SQLite) — every other file only
// talks to the functions exported here, so that's the one place to change.

const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "data");
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

function loadFile(name, fallback) {
  const p = path.join(DATA_DIR, name);
  if (!fs.existsSync(p)) {
    fs.writeFileSync(p, JSON.stringify(fallback, null, 2));
    return fallback;
  }
  try {
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch (e) {
    console.error(`Could not parse ${name}, starting fresh:`, e.message);
    return fallback;
  }
}

function saveFile(name, value) {
  const p = path.join(DATA_DIR, name);
  // Write to a temp file then rename, so a crash mid-write can't corrupt data.
  const tmp = `${p}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, p);
}

let users = loadFile("users.json", []);
let tickets = loadFile("tickets.json", []);
let auditLog = loadFile("audit.json", []);

module.exports = {
  getUsers: () => users,
  saveUsers: (next) => {
    users = next;
    saveFile("users.json", users);
  },
  getTickets: () => tickets,
  saveTickets: (next) => {
    tickets = next;
    saveFile("tickets.json", tickets);
  },
  getAuditLog: () => auditLog,
  appendAudit: (entry) => {
    auditLog = [...auditLog, { ...entry, ts: Date.now() }];
    saveFile("audit.json", auditLog);
  },
};
