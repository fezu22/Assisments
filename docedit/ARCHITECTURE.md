# Architecture note

## Scope decisions

The assignment is intentionally open-ended, so the first job was picking a
slice to execute well rather than a shallow pass at everything. Priorities,
in order:

1. **A document model and sharing model that are actually correct** —
   access control bugs (someone seeing a document they shouldn't) are the
   kind of mistake that matters most in a real product, so every document
   route re-checks ownership/share access server-side, not just in the UI.
2. **An editing experience that feels coherent**, even with a small
   feature set, over a half-working attempt at a bigger one.
3. **Clear file-upload and sharing behavior that's easy to verify by
   clicking around**, since reviewers need to be able to test this quickly.
4. Engineering hygiene (tests, validation, docs) over additional features.

## Why vanilla JS instead of React

The assignment doesn't require a specific frontend framework, and the
UI here is one view (a document list + an editor pane) with no complex
client-side state machine. A framework's build step (bundler config,
JSX transform, dev server) adds real setup and deployment surface for no
functional benefit at this scope, and increases the chance something
breaks in the reviewer's environment. Rich text itself is implemented with
the browser's native `contentEditable` + `execCommand`, which is exactly
what a from-scratch implementation of "bold/italic/underline/headings/
lists" needs and nothing more. If this were growing into a larger product
(more views, more shared client state, routing), that calculus would
flip — React/Next.js is the stack used for the real projects in my
background, and I'd reach for it there.

## Why SQLite over Postgres/Supabase

The assignment explicitly allows "any practical storage approach ... local
file-based store if well documented." SQLite — via Node's built-in
`node:sqlite` (originally `better-sqlite3`, switched to avoid a native
build step on deploy, see below) — gives real SQL, real persistence
across restarts, and zero external services to provision, configure, or
hand credentials for — which matters for a reviewer who just wants to run
`npm install && npm start` and have it work. A second, Cloudflare-hosted
deployment instead uses D1 (Cloudflare's managed SQLite) for the same
reason, in an environment where no filesystem is available at all — see
`CLOUDFLARE_DEPLOY.md`.

## Data model

```
users(id, name, email)
documents(id, title, content_html, owner_id, created_at, updated_at)
shares(document_id, user_id, permission)   -- permission: 'edit' | 'view'
```

`content_html` stores the editor's sanitized-by-the-browser HTML output
directly. This is simple and keeps formatting round-tripping exactly as
authored, at the cost of being React/Markdown-source-of-truth style rather
than a structured document tree (e.g. ProseMirror's JSON format). For the
six formatting primitives in scope, this tradeoff is fine; it would not be
if the editor needed e.g. comments anchored to character ranges.

Access control: a document is visible to a user if `owner_id` matches them,
or a row exists in `shares` for them. Every document route (`GET`, `PATCH`,
`DELETE`, `/share`) re-derives this on the server — the frontend's "role"
field is informational only and never trusted for authorization.

## Mocked auth

There's no password login. The current user is whichever seeded account is
selected in the top-bar dropdown, sent as an `X-User-Id` header on every
request. This is explicitly called out as acceptable scope in the
assignment and keeps the implementation effort on the document/sharing
model rather than on an auth system that wouldn't be exercised by the
grading criteria anyway.

## Concurrency / "real-time"

Saves are autosave-on-edit with a short debounce, last-write-wins. There is
no operational-transform or CRDT layer for simultaneous multi-cursor
editing — that's a substantial feature on its own, and the assignment
explicitly lists "real-time collaboration indicators" as optional stretch
work rather than core scope. Two people editing the same document at the
same moment will overwrite each other's unsaved changes; this is stated
plainly rather than silently glossed over.

## What's deliberately NOT built

- Real authentication/password login (see above).
- Real-time co-editing / presence (see above) — listed as optional stretch.
- Rich version history beyond `updated_at` — listed as optional stretch.
- Upload formats beyond `.txt`/`.md` — the assignment asks for "at least
  one" supported type, and converting arbitrary `.docx` reliably without a
  heavier dependency (e.g. `mammoth`) wasn't worth the time against the
  other priorities above. Clearly stated as a limit in the UI and README.

## With another 2-4 hours, next

1. `.docx` upload support via `mammoth` (HTML extraction).
2. Document version history (append-only snapshots on save, not just
   last-write-wins).
3. Basic CSS/markup sanitization on `content_html` before it's persisted
   (currently relies on the browser's own `execCommand` output; a
   dedicated sanitizer would be the right hardening step before this
   touched real user-generated content at scale).
4. Replace the debounce-based autosave indicator with a proper
   optimistic-concurrency check (reject a save if `updated_at` moved since
   the editor last loaded it), so last-write-wins failures are at least
   surfaced instead of silent.
