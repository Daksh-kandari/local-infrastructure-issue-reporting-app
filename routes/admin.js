const express = require("express");
const db = require("../data");
const { requireResolver } = require("../middleware/auth");
const { ROLES } = require("../constants");

const router = express.Router();
router.use(requireResolver);

function publicUser(u) {
  return { id: u.id, username: u.username, role: u.role, createdAt: u.createdAt };
}

router.get("/users", (req, res) => {
  const users = [...db.getUsers()]
    .sort((a, b) => a.createdAt - b.createdAt)
    .map(publicUser);
  res.json({ users });
});

router.post("/users/:id/role", (req, res) => {
  const { role } = req.body || {};
  if (!ROLES.includes(role)) {
    return res.status(400).json({ error: `role must be one of: ${ROLES.join(", ")}` });
  }

  const users = db.getUsers();
  const target = users.find((u) => u.id === req.params.id);
  if (!target) return res.status(404).json({ error: "User not found." });

  const resolverCount = users.filter((u) => u.role === "resolver").length;
  if (target.role === "resolver" && role !== "resolver" && resolverCount <= 1) {
    return res.status(400).json({ error: "Can't remove the last resolver — promote someone else first." });
  }

  const fromRole = target.role;
  const updated = { ...target, role };
  db.saveUsers(users.map((u) => (u.id === target.id ? updated : u)));
  db.appendAudit({
    type: "role_changed",
    targetUserId: target.id,
    targetUsername: target.username,
    from: fromRole,
    to: role,
    byUserId: req.user.id,
    byUsername: req.user.username,
  });

  res.json({ user: publicUser(updated) });
});

router.get("/audit-log", (req, res) => {
  const log = [...db.getAuditLog()].sort((a, b) => b.ts - a.ts).slice(0, 500);
  res.json({ log });
});

module.exports = router;
