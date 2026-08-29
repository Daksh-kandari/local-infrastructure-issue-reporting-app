const path = require("path");
const express = require("express");
const session = require("express-session");

const authRoutes = require("./routes/auth");
const ticketRoutes = require("./routes/tickets");
const adminRoutes = require("./routes/admin");

const app = express();
const PORT = process.env.PORT || 3000;
const IS_PROD = process.env.NODE_ENV === "production";

if (IS_PROD && !process.env.SESSION_SECRET) {
  console.warn(
    "\n⚠️  SESSION_SECRET is not set. Using an insecure default — set a real " +
      "secret (e.g. `export SESSION_SECRET=$(openssl rand -hex 32)`) before " +
      "deploying anywhere real users will use.\n"
  );
}

// Behind a reverse proxy (Render, Railway, Fly.io, nginx, etc.) this lets
// express-session correctly detect HTTPS so secure cookies work.
app.set("trust proxy", 1);

app.use(express.json());
app.use(
  session({
    name: "groundwork.sid",
    secret: process.env.SESSION_SECRET || "dev-only-secret-change-me",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: IS_PROD,
      maxAge: 1000 * 60 * 60 * 24 * 30, // 30 days
    },
  })
);

app.use("/api/auth", authRoutes);
app.use("/api/tickets", ticketRoutes);
app.use("/api/admin", adminRoutes);

app.use(express.static(path.join(__dirname, "public")));
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Something went wrong on the server." });
});

app.listen(PORT, () => {
  console.log(`Groundwork running at http://localhost:${PORT}`);
});
