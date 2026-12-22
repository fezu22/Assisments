const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

// Use an isolated SQLite file for the test run so it doesn't clobber dev data.
const TEST_DB = path.join(__dirname, "test.sqlite");
for (const f of [TEST_DB, TEST_DB + "-wal", TEST_DB + "-shm"]) {
  if (fs.existsSync(f)) fs.unlinkSync(f);
}
process.env.DOCEDIT_DB = TEST_DB;

const request = require("supertest");
const app = require("../index");

test("create -> fetch -> edit -> share -> second user can see it", async () => {
  // Owner (Faraz) creates a document.
  const createRes = await request(app)
    .post("/api/documents")
    .set("X-User-Id", "u-faraz")
    .send({ title: "Design notes" });
  assert.equal(createRes.status, 201);
  const docId = createRes.body.id;
  assert.equal(createRes.body.title, "Design notes");

  // Another seeded user cannot see it yet.
  const beforeShare = await request(app)
    .get("/api/documents")
    .set("X-User-Id", "u-amna");
  assert.equal(beforeShare.body.shared.length, 0);

  // Owner edits content.
  const editRes = await request(app)
    .patch(`/api/documents/${docId}`)
    .set("X-User-Id", "u-faraz")
    .send({ content_html: "<p>Hello world</p>" });
  assert.equal(editRes.status, 200);
  assert.equal(editRes.body.content_html, "<p>Hello world</p>");

  // Owner shares with Amna.
  const shareRes = await request(app)
    .post(`/api/documents/${docId}/share`)
    .set("X-User-Id", "u-faraz")
    .send({ userId: "u-amna", permission: "edit" });
  assert.equal(shareRes.status, 201);

  // Amna now sees it under "shared".
  const afterShare = await request(app)
    .get("/api/documents")
    .set("X-User-Id", "u-amna");
  assert.equal(afterShare.body.shared.length, 1);
  assert.equal(afterShare.body.shared[0].id, docId);

  // A third, unrelated user still has no access.
  const noAccess = await request(app)
    .get(`/api/documents/${docId}`)
    .set("X-User-Id", "u-bilal");
  assert.equal(noAccess.status, 404);

  // Only the owner can delete.
  const forbiddenDelete = await request(app)
    .delete(`/api/documents/${docId}`)
    .set("X-User-Id", "u-amna");
  assert.equal(forbiddenDelete.status, 403);
});

test("rejects uploads of unsupported file types", async () => {
  const res = await request(app)
    .post("/api/upload")
    .set("X-User-Id", "u-faraz")
    .attach("file", Buffer.from("not allowed"), "notes.pdf");
  assert.equal(res.status, 400);
  assert.match(res.body.error, /Unsupported file type/);
});

test("uploading a .txt file creates a new document with its content", async () => {
  const res = await request(app)
    .post("/api/upload")
    .set("X-User-Id", "u-faraz")
    .attach("file", Buffer.from("First line.\n\nSecond paragraph."), "imported.txt");
  assert.equal(res.status, 201);
  assert.match(res.body.content_html, /First line\./);
  assert.match(res.body.content_html, /Second paragraph\./);
});
