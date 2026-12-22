# DocEdit — lightweight collaborative document editor

A small full-stack app for creating, editing and sharing simple rich-text
documents, built for the Ajaia "AI-Native Full Stack Product Engineer"
take-home assignment.

## What it does

- Create, rename, edit and reopen documents with basic rich-text formatting
  (bold, italic, underline, headings, bulleted/numbered lists).
- Upload a `.txt` or `.md` file and have it turned into a new editable
  document (other file types are rejected with a clear error).
- Share a document with another (seeded) user, with "can edit" / "can view"
  permission, and see owned vs. shared documents separately in the sidebar.
- Everything persists in SQLite, so documents survive a refresh or restart.

## Stack

- **Backend:** Node.js + Express + Node's built-in `node:sqlite`
  (file-based SQL, zero external services to stand up, no native build
  step) + `multer` for uploads. A parallel Cloudflare Workers + D1 version
  of the same API lives in `worker/` — see `CLOUDFLARE_DEPLOY.md`.
- **Frontend:** a single static page with vanilla JS and `contentEditable`
  for rich text (no build step, no framework — see `ARCHITECTURE.md` for why).
- **Auth:** mocked. There's no password login; instead you pick which seeded
  user you're acting as from a dropdown in the top bar. This is explicitly
  allowed by the assignment ("you may simulate users with seeded accounts
  ... mocked auth") and keeps the scope on the document/sharing logic
  instead of building real auth.

## Running locally

```bash
npm install
npm start
# -> http://localhost:3000
```

No environment variables are required. The SQLite file is created at
`data/docedit.sqlite` on first run, seeded with three users:

| Name        | Email              |
|-------------|---------------------|
| Faraz Khalil| faraz@example.com   |
| Amna Tariq  | amna@example.com    |
| Bilal Ahmed | bilal@example.com   |

Switch "Viewing as" in the top bar to act as a different user and see the
sharing flow from both sides.

## Running tests

```bash
npm test
```

Runs against an isolated SQLite file (`server/test/test.sqlite`), so it
never touches your dev data. Covers: create → edit → share → second user
sees it under "Shared with me" → a third user still has no access →
only the owner can delete; plus upload validation (rejects unsupported
file types, correctly imports a `.txt` file).

## Supported upload types

Only `.txt` and `.md` are accepted (2 MB limit), stated in the UI label
("Upload .txt / .md") and enforced server-side. `.md` files get a small
amount of markdown parsing (headings, bold, italic, lists) — enough to
round-trip what this editor itself can produce, not a full CommonMark
implementation.

## What's deliberately out of scope

See `ARCHITECTURE.md` for the full reasoning. In short: no real
authentication, no real-time co-editing (last-write-wins with autosave
instead), no rich document version history, no WYSIWYG beyond the six
formatting controls listed above.
