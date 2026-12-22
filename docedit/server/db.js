const path = require("path");
const fs = require("fs");
const Database = require("better-sqlite3");

const DATA_DIR = path.join(__dirname, "..", "data");
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = process.env.DOCEDIT_DB || path.join(DATA_DIR, "docedit.sqlite");
const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content_html TEXT NOT NULL DEFAULT '',
  owner_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (owner_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS shares (
  document_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  permission TEXT NOT NULL DEFAULT 'edit',
  PRIMARY KEY (document_id, user_id),
  FOREIGN KEY (document_id) REFERENCES documents(id),
  FOREIGN KEY (user_id) REFERENCES users(id)
);
`);

// Seed a small fixed set of users so the sharing flow can be demonstrated
// without building real auth (explicitly called out as acceptable scope
// in the assignment: "You may simulate users with seeded accounts").
const seedUsers = [
  { id: "u-faraz", name: "Faraz Khalil", email: "faraz@example.com" },
  { id: "u-amna", name: "Amna Tariq", email: "amna@example.com" },
  { id: "u-bilal", name: "Bilal Ahmed", email: "bilal@example.com" },
];

const insertUser = db.prepare(
  "INSERT OR IGNORE INTO users (id, name, email) VALUES (?, ?, ?)"
);
for (const u of seedUsers) insertUser.run(u.id, u.name, u.email);

module.exports = db;
