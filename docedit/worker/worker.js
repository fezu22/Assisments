// Cloudflare Worker version of the DocEdit API.
// Same behavior/routes as server/index.js (Express + SQLite), rewritten
// for the Workers runtime: D1 instead of SQLite, native FormData instead
// of multer/fs for uploads, and the static frontend served by the
// platform's "assets" binding (see metadata on deploy) rather than
// express.static.

const ALLOWED_UPLOAD_EXT = [".txt", ".md"];

function json(data, init = {}) {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: { "Content-Type": "application/json", ...(init.headers || {}) },
  });
}

function nowIso() {
  return new Date().toISOString();
}

function uuid() {
  return crypto.randomUUID();
}

function escapeHtml(str) {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function mdToHtml(md) {
  const lines = md.split(/\r?\n/);
  let html = "";
  let inList = null;
  const closeList = () => {
    if (inList) {
      html += `</${inList}>`;
      inList = null;
    }
  };
  const inline = (text) => {
    let t = escapeHtml(text);
    t = t.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    t = t.replace(/_(.+?)_/g, "<em>$1</em>");
    return t;
  };
  for (const raw of lines) {
    const line = raw.trim();
    const heading = line.match(/^(#{1,3})\s+(.*)$/);
    const ul = line.match(/^[-*]\s+(.*)$/);
    const ol = line.match(/^\d+\.\s+(.*)$/);
    if (heading) {
      closeList();
      const level = heading[1].length;
      html += `<h${level + 1}>${inline(heading[2])}</h${level + 1}>`;
    } else if (ul) {
      if (inList !== "ul") {
        closeList();
        html += "<ul>";
        inList = "ul";
      }
      html += `<li>${inline(ul[1])}</li>`;
    } else if (ol) {
      if (inList !== "ol") {
        closeList();
        html += "<ol>";
        inList = "ol";
      }
      html += `<li>${inline(ol[1])}</li>`;
    } else if (line === "") {
      closeList();
    } else {
      closeList();
      html += `<p>${inline(line)}</p>`;
    }
  }
  closeList();
  return html;
}

function txtToHtml(txt) {
  return txt
    .split(/\r?\n\r?\n/)
    .map((para) => `<p>${escapeHtml(para).replace(/\r?\n/g, "<br/>")}</p>`)
    .join("");
}

async function getCurrentUser(request, env) {
  const userId = request.headers.get("X-User-Id") || "u-faraz";
  const row = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(userId).first();
  return row || null;
}

async function docAccess(env, docId, userId) {
  const doc = await env.DB.prepare("SELECT * FROM documents WHERE id = ?").bind(docId).first();
  if (!doc) return null;
  if (doc.owner_id === userId) return { doc, role: "owner" };
  const share = await env.DB.prepare(
    "SELECT * FROM shares WHERE document_id = ? AND user_id = ?"
  )
    .bind(docId, userId)
    .first();
  if (share) return { doc, role: "shared", permission: share.permission };
  return null;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (!path.startsWith("/api/")) {
      // Static assets (the client/ build) are served by the Workers
      // "assets" binding configured at deploy time, which intercepts
      // non-API requests before this fetch handler runs for them in
      // production. This fallback only matters for local wrangler dev
      // without assets wired up.
      return env.ASSETS ? env.ASSETS.fetch(request) : new Response("Not found", { status: 404 });
    }

    const user = await getCurrentUser(request, env);
    if (!user) return json({ error: "Unknown user." }, { status: 401 });

    try {
      // ---- /api/me, /api/users ----
      if (path === "/api/me" && request.method === "GET") {
        return json(user);
      }
      if (path === "/api/users" && request.method === "GET") {
        const { results } = await env.DB.prepare("SELECT id, name, email FROM users").all();
        return json(results);
      }
      if (path === "/api/health" && request.method === "GET") {
        return json({ ok: true });
      }

      // ---- /api/documents ----
      if (path === "/api/documents" && request.method === "GET") {
        const owned = (
          await env.DB.prepare(
            "SELECT * FROM documents WHERE owner_id = ? ORDER BY updated_at DESC"
          )
            .bind(user.id)
            .all()
        ).results;
        const shared = (
          await env.DB.prepare(
            `SELECT d.*, s.permission FROM documents d
             JOIN shares s ON s.document_id = d.id
             WHERE s.user_id = ?
             ORDER BY d.updated_at DESC`
          )
            .bind(user.id)
            .all()
        ).results;
        return json({ owned, shared });
      }

      if (path === "/api/documents" && request.method === "POST") {
        const body = await request.json().catch(() => ({}));
        const title = (body.title || "Untitled document").toString().slice(0, 200);
        const id = uuid();
        const ts = nowIso();
        await env.DB.prepare(
          `INSERT INTO documents (id, title, content_html, owner_id, created_at, updated_at)
           VALUES (?, ?, '', ?, ?, ?)`
        )
          .bind(id, title, user.id, ts, ts)
          .run();
        const doc = await env.DB.prepare("SELECT * FROM documents WHERE id = ?").bind(id).first();
        return json(doc, { status: 201 });
      }

      let m;
      if ((m = path.match(/^\/api\/documents\/([^/]+)$/))) {
        const docId = m[1];
        const access = await docAccess(env, docId, user.id);

        if (request.method === "GET") {
          if (!access) return json({ error: "Document not found or no access." }, { status: 404 });
          const shares =
            access.role === "owner"
              ? (
                  await env.DB.prepare(
                    `SELECT u.id, u.name, u.email, s.permission FROM shares s
                     JOIN users u ON u.id = s.user_id WHERE s.document_id = ?`
                  )
                    .bind(docId)
                    .all()
                ).results
              : [];
          return json({ ...access.doc, role: access.role, permission: access.permission, shares });
        }

        if (request.method === "PATCH") {
          if (!access) return json({ error: "Document not found or no access." }, { status: 404 });
          const body = await request.json().catch(() => ({}));
          const { title, content_html } = body;
          if (title !== undefined && (typeof title !== "string" || title.trim() === "")) {
            return json({ error: "Title must be a non-empty string." }, { status: 400 });
          }
          if (content_html !== undefined && typeof content_html !== "string") {
            return json({ error: "content_html must be a string." }, { status: 400 });
          }
          const current = access.doc;
          const newTitle = title !== undefined ? title.slice(0, 200) : current.title;
          const newContent = content_html !== undefined ? content_html : current.content_html;
          await env.DB.prepare(
            "UPDATE documents SET title = ?, content_html = ?, updated_at = ? WHERE id = ?"
          )
            .bind(newTitle, newContent, nowIso(), current.id)
            .run();
          const doc = await env.DB.prepare("SELECT * FROM documents WHERE id = ?").bind(current.id).first();
          return json(doc);
        }

        if (request.method === "DELETE") {
          const doc = await env.DB.prepare("SELECT * FROM documents WHERE id = ?").bind(docId).first();
          if (!doc) return json({ error: "Document not found." }, { status: 404 });
          if (doc.owner_id !== user.id) {
            return json({ error: "Only the owner can delete this document." }, { status: 403 });
          }
          await env.DB.prepare("DELETE FROM shares WHERE document_id = ?").bind(docId).run();
          await env.DB.prepare("DELETE FROM documents WHERE id = ?").bind(docId).run();
          return new Response(null, { status: 204 });
        }
      }

      if ((m = path.match(/^\/api\/documents\/([^/]+)\/share$/)) && request.method === "POST") {
        const docId = m[1];
        const doc = await env.DB.prepare("SELECT * FROM documents WHERE id = ?").bind(docId).first();
        if (!doc) return json({ error: "Document not found." }, { status: 404 });
        if (doc.owner_id !== user.id) {
          return json({ error: "Only the owner can share this document." }, { status: 403 });
        }
        const body = await request.json().catch(() => ({}));
        const { userId, permission } = body;
        const targetUser = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(userId).first();
        if (!targetUser) return json({ error: "Unknown target user." }, { status: 400 });
        if (targetUser.id === doc.owner_id) {
          return json({ error: "Document owner already has access." }, { status: 400 });
        }
        await env.DB.prepare(
          `INSERT INTO shares (document_id, user_id, permission) VALUES (?, ?, ?)
           ON CONFLICT(document_id, user_id) DO UPDATE SET permission = excluded.permission`
        )
          .bind(docId, targetUser.id, permission === "view" ? "view" : "edit")
          .run();
        return json({ ok: true }, { status: 201 });
      }

      if ((m = path.match(/^\/api\/documents\/([^/]+)\/share\/([^/]+)$/)) && request.method === "DELETE") {
        const [, docId, targetUserId] = m;
        const doc = await env.DB.prepare("SELECT * FROM documents WHERE id = ?").bind(docId).first();
        if (!doc) return json({ error: "Document not found." }, { status: 404 });
        if (doc.owner_id !== user.id) {
          return json({ error: "Only the owner can modify sharing." }, { status: 403 });
        }
        await env.DB.prepare("DELETE FROM shares WHERE document_id = ? AND user_id = ?")
          .bind(docId, targetUserId)
          .run();
        return new Response(null, { status: 204 });
      }

      if (path === "/api/upload" && request.method === "POST") {
        const form = await request.formData();
        const file = form.get("file");
        if (!file || typeof file === "string") {
          return json({ error: "No file uploaded." }, { status: 400 });
        }
        const name = file.name || "upload.txt";
        const ext = (name.match(/\.[^.]+$/) || [""])[0].toLowerCase();
        if (!ALLOWED_UPLOAD_EXT.includes(ext)) {
          return json(
            { error: `Unsupported file type "${ext}". Only .txt and .md are supported.` },
            { status: 400 }
          );
        }
        if (file.size > 2 * 1024 * 1024) {
          return json({ error: "File too large (2MB limit)." }, { status: 400 });
        }
        const raw = await file.text();
        const html = ext === ".md" ? mdToHtml(raw) : txtToHtml(raw);
        const title = name.replace(/\.[^.]+$/, "").slice(0, 200) || "Imported document";
        const id = uuid();
        const ts = nowIso();
        await env.DB.prepare(
          `INSERT INTO documents (id, title, content_html, owner_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
          .bind(id, title, html, user.id, ts, ts)
          .run();
        const doc = await env.DB.prepare("SELECT * FROM documents WHERE id = ?").bind(id).first();
        return json(doc, { status: 201 });
      }

      return json({ error: "Not found." }, { status: 404 });
    } catch (err) {
      return json({ error: err.message || "Internal error." }, { status: 500 });
    }
  },
};
