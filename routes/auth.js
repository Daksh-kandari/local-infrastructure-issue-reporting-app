const express = require("express");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const db = require("../data");
const { currentUser } = require("../middleware/auth");

const router = express.Router();

const USERNAME_RE = /^[a-zA-Z0-9_]{3,24}$/;

function publicUser(u) {
  return { id: u.id, username: u.username, role: u.role, createdAt: u.createdAt };
}

router.post("/register", async (req, res) => {
  const { username, password } = req.body || {};

  if (typeof username !== "string" || !USERNAME_RE.test(username)) {
    return res.status(400).json({
      error: "Username must be 3-24 characters: letters, numbers, underscores only.",
    });
  }
  if (typeof password !== "string" || password.length < 8) {
    return res.status(400).json({ error: "Password must be at least 8 characters." });
  }

  const users = db.getUsers();
  if (users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
    return res.status(409).json({ error: "That username is taken." });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const isFirstUser = users.length === 0;

  const user = {
    id: crypto.randomUUID(),
    username,
    passwordHash,
    // The very first account on a fresh board becomes a resolver so someone
    // can manage roles. Everyone after that starts as a plain reporter.
    role: isFirstUser ? "resolver" : "reporter",
    createdAt: Date.now(),
  };

  db.saveUsers([...users, user]);
  db.appendAudit({ type: "user_registered", userId: user.id, username: user.username, role: user.role });

  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ error: "Could not start a session." });
    req.session.userId = user.id;
    res.json({ user: publicUser(user) });
  });
});

router.post("/login", async (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== "string" || typeof password !== "string") {
    return res.status(400).json({ error: "Username and password are required." });
  }

  const user = db.getUsers().find((u) => u.username.toLowerCase() === username.toLowerCase());
  // Always run bcrypt.compare, even with a dummy hash, so login timing
  // doesn't reveal whether a username exists.
  const ok = user
    ? await bcrypt.compare(password, user.passwordHash)
    : await bcrypt.compare(password, "$2a$10$invalidsaltinvalidsaltinvalidsalt.hash");

  if (!user || !ok) {
    return res.status(401).json({ error: "Wrong username or password." });
  }

  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ error: "Could not start a session." });
    req.session.userId = user.id;
    res.json({ user: publicUser(user) });
  });
});

router.post("/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("connect.sid");
    res.json({ ok: true });
  });
});

router.get("/me", (req, res) => {
  const user = currentUser(req);
  res.json({ user: user ? publicUser(user) : null });
});

module.exports = router;
