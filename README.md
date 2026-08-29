# Groundwork

A local infrastructure issue reporting board with real accounts, roles, and an audit trail.

- **Reporters** (the default role) sign up, file issues, and browse the board.
- **Resolvers** can additionally advance/reopen ticket status, add notes, delete
  reports, and promote/demote other users. The very first account created on a
  fresh board automatically becomes a resolver, so there's always someone who
  can manage roles.
- Every status change, note, deletion, and role change is written to an audit
  log (Manage Board → Audit Log).

## How it's built

- **Backend:** Node.js + Express. No external database server — data is
  stored as JSON files in `data/` (see `data.js`). That keeps setup to
  "install Node, run one command," and is plenty for a board used by a
  household, street, or small building. If you outgrow it, swap `data.js`
  for a real database; nothing else needs to change.
- **Auth:** passwords are hashed with bcrypt (`bcryptjs`, pure JS, no native
  build step). Sessions are server-side cookies via `express-session`.
- **Frontend:** plain HTML/CSS/JS in `public/` — no build step, no bundler.
  Open `index.html` served by the Express app and it just works.

## Run it locally

Requires [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install
npm start
```

Then open **http://localhost:3000**. Create an account — the first one you
create becomes a resolver.

## Deploying somewhere real

This runs anywhere that can run a Node process (Render, Railway, Fly.io, a
VPS, etc.). A few things to do before real people use it:

1. **Set a real session secret.** By default it uses an insecure placeholder.
   ```bash
   export SESSION_SECRET=$(openssl rand -hex 32)
   export NODE_ENV=production
   ```
   In production mode, cookies are marked `secure`, so the app must be served
   over HTTPS (most hosts handle this for you automatically).

2. **Persist the `data/` directory.** It holds `users.json`, `tickets.json`,
   and `audit.json`. On platforms with ephemeral filesystems (some free
   tiers), attach a persistent volume/disk and point the app at it, or the
   board will reset on every redeploy.

3. **Back it up occasionally.** It's just three JSON files — copy them
   somewhere safe on a schedule if the data matters to you.

4. **Consider a rate limiter** (e.g. `express-rate-limit`) on `/api/auth/*`
   if this will be reachable from the open internet, to slow down password
   guessing.

## Project layout

```
server.js              Express app setup, sessions, static file serving
data.js                 JSON-file persistence (users, tickets, audit log)
constants.js             Shared categories/statuses/severities/roles
middleware/auth.js       requireLogin / requireResolver guards
routes/auth.js           register, login, logout, /me
routes/tickets.js        create/list tickets, status changes, notes, delete
routes/admin.js           user list, role changes, audit log (resolvers only)
public/                  frontend: index.html, styles.css, app.js
data/                    JSON data files (created automatically on first run)
```

## Known limitations

- No password-reset flow — if someone forgets their password, a resolver
  would need to help via direct database edit, or you add one.
- No email verification or CAPTCHA, so anyone who can reach the app can
  register an account.
- Single-process, file-based storage isn't built for high concurrency —
  fine for a neighborhood board, not for a citywide deployment.
