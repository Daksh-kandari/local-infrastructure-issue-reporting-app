const db = require("../data");

function currentUser(req) {
  if (!req.session || !req.session.userId) return null;
  return db.getUsers().find((u) => u.id === req.session.userId) || null;
}

function requireLogin(req, res, next) {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: "Sign in required." });
  req.user = user;
  next();
}

function requireResolver(req, res, next) {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: "Sign in required." });
  if (user.role !== "resolver") {
    return res.status(403).json({ error: "Resolver access required." });
  }
  req.user = user;
  next();
}

module.exports = { currentUser, requireLogin, requireResolver };
