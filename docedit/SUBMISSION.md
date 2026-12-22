# Submission — DocEdit (Ajaia Full Stack Product Engineer assignment)

## Included in this folder

- `server/` — Express API, SQLite access layer (`db.js`), automated tests
  (`server/test/documents.test.js`).
- `client/` — static frontend (`index.html`, `app.js`, `style.css`), no
  build step.
- `worker/` — Cloudflare Workers + D1 port of the same API.
- `README.md` — setup/run instructions, supported upload types, seeded
  users.
- `ARCHITECTURE.md` — scope decisions and tradeoffs, data model, what was
  deliberately left out and why, what I'd build next with more time.
- `AI_WORKFLOW.md` — which AI tools were used, what was changed/rejected,
  how output was verified, and how the walkthrough video was produced.
- `CLOUDFLARE_DEPLOY.md` — how the Cloudflare deployment is set up.
- `package.json` — dependencies and `npm start` / `npm test` scripts.

## Live deployment

- **Primary (Cloudflare Workers + D1)**: https://docedit.muhammadfarazkhalil94.workers.dev
- **Secondary (Railway)**: https://docedit-production-98f08194.up.railway.app

Both run the same feature set against separately seeded data. See
`CLOUDFLARE_DEPLOY.md` for how the Cloudflare one is wired up.

## Walkthrough video

A ~2:47 captioned walkthrough with narration, covering document creation,
rich-text formatting, file upload, sharing, and per-user access control:

https://drive.google.com/file/d/1BFYbAQCcW88gqzl2LfvWd6nxFyvgN6Vd/view

Full folder (also contains this repo's docs, plus the earlier silent
version): https://drive.google.com/drive/folders/1071qKZf0Y63RwMpP_ZKgbWghZ7-Y3EBp

How the video and its voiceover were produced is disclosed in
`AI_WORKFLOW.md`.

## Status

- **Working**: document create/rename/edit/reopen with bold/italic/
  underline/headings/lists; `.txt`/`.md` upload → new document; sharing
  with edit/view permission and owned-vs-shared sidebar split; SQLite
  persistence across restarts; 3 automated tests passing.
- **Incomplete / deliberately out of scope**: real auth (mocked via a user
  switcher), real-time co-editing, document version history, `.docx`
  upload. All explained in `ARCHITECTURE.md`.
- **With another 2-4 hours**: `.docx` upload via `mammoth`, append-only
  version history, HTML sanitization on persisted content, optimistic
  concurrency control on save. Full list in `ARCHITECTURE.md`.
