# Submission — DocEdit (Ajaia Full Stack Product Engineer assignment)

## Included in this folder

- `server/` — Express API, SQLite access layer (`db.js`), automated tests
  (`server/test/documents.test.js`).
- `client/` — static frontend (`index.html`, `app.js`, `style.css`), no
  build step.
- `README.md` — setup/run instructions, supported upload types, seeded
  users.
- `ARCHITECTURE.md` — scope decisions and tradeoffs, data model, what was
  deliberately left out and why, what I'd build next with more time.
- `AI_WORKFLOW.md` — which AI tools were used, what was changed/rejected,
  how output was verified.
- `walkthrough_video_url.txt` — link to the recorded walkthrough.
- `package.json` — dependencies and `npm start` / `npm test` scripts.

## Live deployment

See `walkthrough_video_url.txt` for the demo video and the live URL noted
there / in this file once deployed (filled in after deployment — see
deployment status note below).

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
