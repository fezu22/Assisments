# Walkthrough video script (3-5 minutes)

Record with Loom (free) or your phone + screen recorder. Read naturally,
don't worry about being word-perfect — just hit every beat below.

---

**[0:00-0:20] Intro — what this is**

"Hi, I'm Faraz. This is DocEdit, a lightweight collaborative document
editor I built for this assignment — create and edit rich-text documents,
upload a file to turn it into a document, and share documents between
users."

**[0:20-1:30] Main user flow — creating and editing**

- Click "+ New document". Show it appears in "My documents" on the left.
- Type a title.
- Type some content in the body, then use the toolbar: Bold, Italic,
  Underline, a Heading, a bulleted list.
- Say: "Everything autosaves — you can see the 'Saved' indicator here — and
  it's stored in SQLite, so if I refresh the page..." *(refresh the
  browser)* "...it's all still here."

**[1:30-2:15] File upload**

- Click "Upload .txt / .md", pick a small .txt or .md file.
- Show it becomes a new document automatically, with the content inside.
- Say: "Only .txt and .md are supported right now — that's stated in the
  upload button and in the README. I kept upload scope narrow on purpose
  rather than trying to half-support more formats."

**[2:15-3:15] Sharing**

- Open a document you own, click "Share".
- Pick another seeded user (e.g. Amna), grant "Can edit" access.
- Switch "Viewing as" in the top bar to that user.
- Show the document now appears under "Shared with me" for them.
- Switch back to a third user (Bilal) and show they do *not* see it —
  say: "that's enforced on the server, not just hidden in the UI."

**[3:15-3:45] What I deprioritized**

"I kept this intentionally scoped. There's no real password login — I'm
using a seeded-user switcher instead, which the assignment explicitly
allows. There's no real-time co-editing or version history either — those
were listed as optional stretch goals, and I'd rather ship the core flows
solidly than half-build everything. All of this is written out in
ARCHITECTURE.md."

**[3:45-4:30] Key implementation decisions + AI workflow**

"On the stack side: I used plain Node/Express with SQLite, and a vanilla
JS frontend instead of React — there's really one view here, so a build
step would've added risk for no benefit.

For AI: I used Claude to scaffold the backend, frontend and test suite,
then reviewed and verified everything myself — ran the automated tests,
hit the API with curl, and actually looked at rendered screenshots, which
is how I caught and fixed a CSS bug where the share modal was showing by
default. The full breakdown of what I changed and how I verified things
is in AI_WORKFLOW.md."

**[4:30-end] Close**

"That's the core flow — create, edit, upload, share, all persisted. Thanks
for watching."

---

### After recording

1. Upload to Loom (or YouTube as "Unlisted").
2. Copy the share link.
3. Paste it into `walkthrough_video_url.txt` in the repo, and into the
   Ajaia submission form's "Video Submission Link" field.
