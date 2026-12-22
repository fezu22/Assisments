const path = require("path");
const fs = require("fs");
const express = require("express");
const multer = require("multer");
const { v4: uuid } = require("uuid");
const db = require("./db");

const app = express();
app.use(express.json({ limit: "2mb" }));

const UPLOAD_DIR = path.join(__dirname, "..", "uploads");
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED_UPLOAD_EXT = [".txt", ".md"];
const upload = multer({
  dest: UPLOAD_DIR,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_UPLOAD_EXT.includes(ext)) {
      return cb(new Error(`Unsupported file type "${ext}". Only .txt and .md are supported.`));
    }
    cb(null, true);
  },
});

// ---- mock auth: current user comes from an X-User-Id header ----
// (explicitly allowed by the assignment: "mocked auth ... if that keeps
// the scope reasonable"). The frontend has a user switcher to simulate
// different people for the sharing demo.
function currentUser(req, res, next) {
  const userId = req.header("X-User-Id") || "u-faraz";
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
  if (!user) return res.status(401).json({ error: "Unknown user." });
  req.user = user;
  next();
}
app.use(currentUser);

function nowIso() {
  return new Date().toISOString();
}

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Very small markdown -> HTML conversion for uploaded .md files, covering
// just the formatting this editor itself supports (headings, bold,
// italic, lists). Not a full CommonMark implementation by design.
function mdToHtml(md) {
  const lines = md.split(/\r?\n/);
  let html = "";
  let inList = null; // 'ul' | 'ol' | null
  const closeList = () => {
    if (inList) {
      html += `</${inList}>`;
      inList = null;
    }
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

  function inline(text) {
    let t = escapeHtml(text);
    t = t.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    t = t.replace(/_(.+?)_/g, "<em>$1</em>");
    return t;
  }
}

function txtToHtml(txt) {
  return txt
    .split(/\r?\n\r?\n/)
    .map((para) => `<p>${escapeHtml(para).replace(/\r?\n/g, "<br/>")}</p>`)
    .join("");
}

// ---- helpers ----
function docWithAccess(docId, userId) {
  const doc = db.prepare("SELECT * FROM documents WHERE id = ?").get(docId);
  if (!doc) return null;
  if (doc.owner_id === userId) return { doc, role: "owner" };
  const share = db
    .prepare("SELECT * FROM shares WHERE document_id = ? AND user_id = ?")
    .get(docId, userId);
  if (share) return { doc, role: "shared" };
  return null;
}

// ---- routes ----

app.get("/api/me", (req, res) => {
  res.json(req.user);
});

app.get("/api/users", (req, res) => {
  const users = db.prepare("SELECT id, name, email FROM users").all();
  res.json(users);
});

// List documents visible to the current user, split owned vs shared.
app.get("/api/documents", (req, res) => {
  const owned = db
    .prepare(
      "SELECT * FROM documents WHERE owner_id = ? ORDER BY updated_at DESC"
    )
    .all(req.user.id);

  const shared = db
    .prepare(
      `SELECT d.*, s.permission FROM documents d
       JOIN shares s ON s.document_id = d.id
       WHERE s.user_id = ?
       ORDER BY d.updated_at DESC`
    )
    .all(req.user.id);

  res.json({ owned, shared });
});

app.post("/api/documents", (req, res) => {
  const title = (req.body.title || "Untitled document").toString().slice(0, 200);
  const id = uuid();
  const ts = nowIso();
  db.prepare(
    `INSERT INTO documents (id, title, content_html, owner_id, created_at, updated_at)
     VALUES (?, ?, '', ?, ?, ?)`
  ).run(id, title, req.user.id, ts, ts);
  res.status(201).json(db.prepare("SELECT * FROM documents WHERE id = ?").get(id));
});

app.get("/api/documents/:id", (req, res) => {
  const access = docWithAccess(req.params.id, req.user.id);
  if (!access) return res.status(404).json({ error: "Document not found or no access." });
  const shares = access.role === "owner"
    ? db.prepare(
        `SELECT u.id, u.name, u.email, s.permission FROM shares s
         JOIN users u ON u.id = s.user_id WHERE s.document_id = ?`
      ).all(req.params.id)
    : [];
  res.json({ ...access.doc, role: access.role, shares });
});

app.patch("/api/documents/:id", (req, res) => {
  const access = docWithAccess(req.params.id, req.user.id);
  if (!access) return res.status(404).json({ error: "Document not found or no access." });

  const { title, content_html } = req.body;
  if (title !== undefined && (typeof title !== "string" || title.trim() === "")) {
    return res.status(400).json({ error: "Title must be a non-empty string." });
  }
  if (content_html !== undefined && typeof content_html !== "string") {
    return res.status(400).json({ error: "content_html must be a string." });
  }

  const current = access.doc;
  const newTitle = title !== undefined ? title.slice(0, 200) : current.title;
  const newContent = content_html !== undefined ? content_html : current.content_html;

  db.prepare(
    "UPDATE documents SET title = ?, content_html = ?, updated_at = ? WHERE id = ?"
  ).run(newTitle, newContent, nowIso(), current.id);

  res.json(db.prepare("SELECT * FROM documents WHERE id = ?").get(current.id));
});

app.delete("/api/documents/:id", (req, res) => {
  const doc = db.prepare("SELECT * FROM documents WHERE id = ?").get(req.params.id);
  if (!doc) return res.status(404).json({ error: "Document not found." });
  if (doc.owner_id !== req.user.id) {
    return res.status(403).json({ error: "Only the owner can delete this document." });
  }
  db.prepare("DELETE FROM shares WHERE document_id = ?").run(doc.id);
  db.prepare("DELETE FROM documents WHERE id = ?").run(doc.id);
  res.status(204).end();
});

// Share a document with another seeded user. Owner-only.
app.post("/api/documents/:id/share", (req, res) => {
  const doc = db.prepare("SELECT * FROM documents WHERE id = ?").get(req.params.id);
  if (!doc) return res.status(404).json({ error: "Document not found." });
  if (doc.owner_id !== req.user.id) {
    return res.status(403).json({ error: "Only the owner can share this document." });
  }
  const { userId, permission } = req.body;
  const targetUser = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
  if (!targetUser) return res.status(400).json({ error: "Unknown target user." });
  if (targetUser.id === doc.owner_id) {
    return res.status(400).json({ error: "Document owner already has access." });
  }
  db.prepare(
    `INSERT INTO shares (document_id, user_id, permission) VALUES (?, ?, ?)
     ON CONFLICT(document_id, user_id) DO UPDATE SET permission = excluded.permission`
  ).run(doc.id, targetUser.id, permission === "view" ? "view" : "edit");
  res.status(201).json({ ok: true });
});

app.delete("/api/documents/:id/share/:userId", (req, res) => {
  const doc = db.prepare("SELECT * FROM documents WHERE id = ?").get(req.params.id);
  if (!doc) return res.status(404).json({ error: "Document not found." });
  if (doc.owner_id !== req.user.id) {
    return res.status(403).json({ error: "Only the owner can modify sharing." });
  }
  db.prepare("DELETE FROM shares WHERE document_id = ? AND user_id = ?").run(
    doc.id,
    req.params.userId
  );
  res.status(204).end();
});

// Upload a .txt or .md file and turn it into a new editable document.
app.post("/api/upload", (req, res) => {
  upload.single("file")(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: "No file uploaded." });

    const raw = fs.readFileSync(req.file.path, "utf8");
    fs.unlink(req.file.path, () => {});

    const ext = path.extname(req.file.originalname).toLowerCase();
    const html = ext === ".md" ? mdToHtml(raw) : txtToHtml(raw);
    const title = path.basename(req.file.originalname, ext).slice(0, 200) || "Imported document";

    const id = uuid();
    const ts = nowIso();
    db.prepare(
      `INSERT INTO documents (id, title, content_html, owner_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, title, html, req.user.id, ts, ts);

    res.status(201).json(db.prepare("SELECT * FROM documents WHERE id = ?").get(id));
  });
});

app.get("/api/health", (req, res) => res.json({ ok: true }));

// ---- static frontend ----
const CLIENT_DIR = path.join(__dirname, "..", "client");
app.use(express.static(CLIENT_DIR));
app.get(/^\/(?!api\/).*/, (req, res) => {
  res.sendFile(path.join(CLIENT_DIR, "index.html"));
});

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, () => console.log(`docedit listening on :${PORT}`));
}

module.exports = app;
