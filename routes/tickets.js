const express = require("express");
const crypto = require("crypto");
const db = require("../data");
const { requireLogin, requireResolver } = require("../middleware/auth");
const { CATEGORIES, STATUSES, SEVERITIES } = require("../constants");

const router = express.Router();
const CATEGORY_IDS = CATEGORIES.map((c) => c.id);

router.use(requireLogin);

router.get("/", (req, res) => {
  const tickets = [...db.getTickets()].sort((a, b) => b.createdAt - a.createdAt);
  res.json({ tickets });
});

router.post("/", (req, res) => {
  const { title, category, location, description, severity } = req.body || {};

  if (typeof title !== "string" || !title.trim()) {
    return res.status(400).json({ error: "Title is required." });
  }
  if (typeof location !== "string" || !location.trim()) {
    return res.status(400).json({ error: "Location is required." });
  }
  if (!CATEGORY_IDS.includes(category)) {
    return res.status(400).json({ error: "Invalid category." });
  }
  if (!SEVERITIES.includes(severity)) {
    return res.status(400).json({ error: "Invalid severity." });
  }

  const tickets = db.getTickets();
  const nextNumber = tickets.reduce((m, t) => Math.max(m, t.number || 0), 0) + 1;

  const ticket = {
    id: crypto.randomUUID(),
    number: nextNumber,
    title: title.trim().slice(0, 200),
    category,
    location: location.trim().slice(0, 200),
    description: typeof description === "string" ? description.trim().slice(0, 2000) : "",
    severity,
    status: "reported",
    reporterId: req.user.id,
    reporterUsername: req.user.username,
    createdAt: Date.now(),
    notes: [],
  };

  db.saveTickets([ticket, ...tickets]);
  db.appendAudit({
    type: "ticket_created",
    ticketId: ticket.id,
    ticketNumber: ticket.number,
    byUserId: req.user.id,
    byUsername: req.user.username,
  });

  res.status(201).json({ ticket });
});

function findTicketOr404(req, res) {
  const ticket = db.getTickets().find((t) => t.id === req.params.id);
  if (!ticket) {
    res.status(404).json({ error: "Report not found." });
    return null;
  }
  return ticket;
}

// Resolver-only from here down.
router.use(requireResolver);

router.patch("/:id/status", (req, res) => {
  const ticket = findTicketOr404(req, res);
  if (!ticket) return;

  const { action } = req.body || {};
  const idx = STATUSES.indexOf(ticket.status);
  let nextStatus;

  if (action === "advance") {
    nextStatus = STATUSES[Math.min(idx + 1, STATUSES.length - 1)];
  } else if (action === "reopen") {
    nextStatus = "reported";
  } else {
    return res.status(400).json({ error: "action must be 'advance' or 'reopen'." });
  }

  const fromStatus = ticket.status;
  const updated = { ...ticket, status: nextStatus };
  db.saveTickets(db.getTickets().map((t) => (t.id === ticket.id ? updated : t)));
  db.appendAudit({
    type: "status_changed",
    ticketId: ticket.id,
    ticketNumber: ticket.number,
    from: fromStatus,
    to: nextStatus,
    byUserId: req.user.id,
    byUsername: req.user.username,
  });

  res.json({ ticket: updated });
});

router.post("/:id/notes", (req, res) => {
  const ticket = findTicketOr404(req, res);
  if (!ticket) return;

  const { text } = req.body || {};
  if (typeof text !== "string" || !text.trim()) {
    return res.status(400).json({ error: "Note text is required." });
  }

  const note = {
    id: crypto.randomUUID(),
    text: text.trim().slice(0, 1000),
    byUserId: req.user.id,
    byUsername: req.user.username,
    ts: Date.now(),
  };
  const updated = { ...ticket, notes: [...ticket.notes, note] };
  db.saveTickets(db.getTickets().map((t) => (t.id === ticket.id ? updated : t)));
  db.appendAudit({
    type: "note_added",
    ticketId: ticket.id,
    ticketNumber: ticket.number,
    byUserId: req.user.id,
    byUsername: req.user.username,
  });

  res.status(201).json({ ticket: updated });
});

router.delete("/:id", (req, res) => {
  const ticket = findTicketOr404(req, res);
  if (!ticket) return;

  db.saveTickets(db.getTickets().filter((t) => t.id !== ticket.id));
  db.appendAudit({
    type: "ticket_deleted",
    ticketId: ticket.id,
    ticketNumber: ticket.number,
    title: ticket.title,
    byUserId: req.user.id,
    byUsername: req.user.username,
  });

  res.json({ ok: true });
});

module.exports = router;
