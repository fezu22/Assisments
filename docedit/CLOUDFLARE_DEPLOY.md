# Cloudflare Workers deployment

In addition to the Node/Express version (`server/`) used for local dev and
the Railway deploy, there's a Cloudflare Workers port of the same API in
`worker/worker.js`, deployed to:

**https://docedit.muhammadfarazkhalil94.workers.dev**

This avoids Railway's free-tier project limit. It's deployed as:

- A Worker (`docedit`) running `worker/worker.js`
- A D1 database (`docedit-db`) with the same `users` / `documents` /
  `shares` schema and seed data as `server/db.js`
- Static assets (`client/index.html`, `client/style.css`, `client/app.js`)
  served directly by the Worker's assets binding

The Worker reimplements the same routes as `server/index.js` by hand
(D1's API is async, and file uploads use native `FormData`/`File` instead
of `multer`/temp files — there's no filesystem in Workers). Behavior is
identical from the frontend's point of view; the same `client/` files are
served either way.

To redeploy after a code change, the schema and deploy steps were run
directly against the Cloudflare API (D1 "Query Database", Workers
"Assets Upload Session" + "Upload" + script PUT with a `d1` binding and
the asset JWT) — see the session history for the exact calls, or use
`wrangler deploy` with a `wrangler.toml` binding `DB` to the
`docedit-db` D1 database and an `assets` block pointing at `client/`.
