# AI Wrapped

A Spotify-Wrapped-style story for your AI chat history. Drop in a ChatGPT or Claude data export and get stats, habits, top topics, a "most unique prompt", an estimated "top X%" and an AI personality, plus a shareable image.

**Runs 100% in the browser.** There is no backend: the export is parsed in a Web Worker and never uploaded. It costs $0 to host.

## Getting an export
- **ChatGPT:** Settings → Data controls → Export data → Confirm → download ZIP from email.
- **Claude:** Settings → Privacy → Export data. The email links to a download list (a `manifest-….json`); drop it on the site to get the download buttons, or open the links yourself.

Drop the ZIPs as-is, all at once or one at a time (they're combined). A bare `conversations.json` also works.

What's read from a Claude export:

| File | Used for |
|---|---|
| `conversations-000.zip` | All the chat cards |
| `claude_code_cloud-000.zip` | Claude Code Wrapped page (cloud sessions) |
| `frames-000.zip` (artifacts) | "Things you made" card |
| `projects-000.zip` | "Things you made" card (names and counts only) |
| `memories-000.zip`, `light_metadata-000.zip` | Never read: skipped before unzipping (they hold Claude's memory text, account details and login IPs) |

## Claude Code Wrapped (`/claude-code/`)
A separate page for Claude Code, linked from the main page. It covers the **last 30 days**, because Claude Code deletes local session history that hasn't been active for 30 days (`cleanupPeriodDays`; set it to e.g. 365 in `~/.claude/settings.json` to keep more).

Local sessions live in `~/.claude/projects` (Windows: `C:\Users\<you>\.claude\projects`). Drag the `.claude` folder or its `projects` folder onto the page, or use "Choose folder". Only the `<uuid>.jsonl` session logs are read, and only counts are kept: active time, prompts, tools, commands, files and lines edited, tokens and models. Prompt text and file contents aren't stored.

The logs exist only on the computer where each session ran (they aren't synced to your account or included in the export). If you code on several computers, zip the `projects` folder on each and drop the ZIPs together. Cloud sessions come from the export's `claude_code_cloud` ZIP.

## Optional "AI insights" unlock
The site builds a prompt from a time-spread sample of your own messages (~11K tokens max). You paste it into your own ChatGPT/Claude, paste the JSON reply back, and get AI-written cards (themes, funniest prompt, obsession, roast, compliment). The site never calls an AI API.

## Develop
```bash
npm install
npm run dev     # http://localhost:3000
npm test        # parser / stats / percentile / narrative tests
npm run build
```
Use "Try it with demo data" on the landing page to test without an export.

## Deploy (free)
The site is a fully static export (`npm run build` writes it to `out/`), so any static host works.

**GitHub Pages:** in the repo go to Settings → Pages → Source and pick **GitHub Actions**. Every push to `main` then runs `.github/workflows/deploy.yml`, which tests, builds and publishes the site to `https://<user>.github.io/<repo>/`. The workflow sets `PAGES_BASE_PATH` so assets load from the `/<repo>` subpath; locally it is unset and the site serves from `/`.

## Where things live
- `lib/parsers/`: ChatGPT and Claude export → normalized conversations; `code.ts` reads Claude Code logs, artifacts and Projects
- `lib/codeStats.ts`: Claude Code and "things you made" stats (active time, per-day minutes, languages, tools, commands, tokens)
- `components/CodeApp.tsx`, `components/story/codeCards.tsx`, `app/claude-code/page.tsx`: the Claude Code Wrapped page
- `components/collectFiles.ts`, `components/Dropzone.tsx`: file and folder drops, shared by both pages
- `lib/stats.ts`: all numeric stats and heuristic cards (topics, unique prompt, persona)
- `lib/text.ts`: stopwords and topic keyword lists (tune these!)
- `lib/percentile.ts`: the modeled "top X%" curve (constants are guesses; always labeled "estimated")
- `lib/narrative.ts`: the unlock prompt builder and reply parser
- `components/story/cards.tsx`: the card deck; add or reorder cards here
