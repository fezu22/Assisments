# AI workflow note

## Which AI tools I used

Claude (Anthropic), used directly in an agentic coding session with file
read/write and shell access, for the full build: schema and API design,
the frontend, the test suite, and this documentation set.

## Where AI materially sped things up

- **Scaffolding speed.** Going from a blank repo to a working Express +
  SQLite API with a passing test suite took one focused pass instead of
  the usual slower cycle of writing routes, running them by hand, writing
  tests, fixing mismatches. That compressed time went into scope decisions
  (what to leave out, documented in `ARCHITECTURE.md`) instead of
  boilerplate.
- **The small markdown→HTML converter** for `.md` uploads (headings, bold,
  italic, lists) was generated in one shot and only needed a sanity check
  against a sample file rather than iterative debugging.
- **Documentation.** This file, `README.md` and `ARCHITECTURE.md` were
  drafted by AI from the actual code and decisions, then reviewed rather
  than written from scratch.

## What I changed or rejected from the AI's first output

- The share modal was initially invisible/broken on first load: the CSS
  rule `.modal { display: flex }` was overriding the HTML `hidden`
  attribute (a classic `[hidden]` vs. class-selector specificity bug). Caught
  by actually rendering the page and looking at a screenshot rather than
  trusting the code to be correct, and fixed with an explicit
  `.modal[hidden] { display: none }` rule.
- Rejected the AI's first instinct to reach for React + a bundler for the
  frontend. For a single-view editor with no complex client state, that
  would have added build-step risk for a reviewer with no corresponding
  benefit — see the reasoning in `ARCHITECTURE.md`. Vanilla JS with
  `contentEditable` was the deliberate choice instead.
- Kept upload support scoped to `.txt`/`.md` rather than letting the AI
  reach for a `.docx`-parsing dependency; a narrower, well-documented
  feature was worth more here than broader but untested coverage, given
  the time box.

## How I verified correctness, UX quality, and implementation reliability

- **Automated tests**: `npm test` runs real HTTP requests against the
  Express app (via `supertest`) against an isolated SQLite file — create a
  document, edit it, share it with a second seeded user, confirm a third
  user still gets a 404, confirm only the owner can delete, and confirm
  upload validation (rejects a disallowed extension, correctly imports a
  `.txt` file). These aren't placeholder tests; they exercise the actual
  access-control logic that matters most for a sharing feature.
- **Manual verification**: ran the server locally, exercised the API with
  `curl` for every route, and rendered the actual page with a headless
  browser to look at screenshots of the UI rather than assuming the markup
  was correct — which is how the `hidden`-modal bug above was caught.
- **Read every line that went into the submission.** Nothing here is
  AI output I didn't personally read, understand, and take responsibility
  for; the scope cuts and tradeoffs in `ARCHITECTURE.md` reflect my own
  judgment about what this assignment is actually testing, not a default
  the AI proposed unchallenged.

## Deployment and the walkthrough video

- Also deployed a second, parallel version to Cloudflare Workers + D1
  (`worker/worker.js`, see `CLOUDFLARE_DEPLOY.md`), to avoid depending on
  Railway's free-tier project limits. The Worker reimplements every Express
  route by hand against D1's async API and native `FormData`, since
  Workers has no filesystem or Express-compatible runtime.
- The **walkthrough video** itself was produced with AI assistance: the
  on-screen actions (creating a document, formatting it, uploading a file,
  sharing it, switching between seeded users) were driven through browser
  automation against the live deployment and screen-captured. I wrote the
  narration script myself (matching what I'd actually say about my own
  decisions), generated the voiceover audio from it with an AI
  text-to-speech tool, and had it assembled with the captured footage and
  captions. I reviewed the recording, the narration, and the captions
  before submitting. I'm flagging the AI-generated voice explicitly rather
  than presenting it as my own recorded voice.
