# AI Wrapped

A Spotify-Wrapped-style story for your AI chat history. Drop in a ChatGPT or Claude data export and get stats, habits, top topics, a "most unique prompt", an estimated "top X%" and an AI personality, plus a shareable image.

**Runs 100% in the browser.** There is no backend: the export is parsed in a Web Worker and never uploaded. It costs $0 to host.

## Getting an export
- **ChatGPT:** Settings → Data controls → Export data → Confirm → download ZIP from email.
- **Claude:** Settings → Privacy → Export data → download ZIP from email.

Drop the ZIP as-is (both at once to combine). A bare `conversations.json` also works.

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
- `lib/parsers/`: ChatGPT and Claude export → normalized conversations
- `lib/stats.ts`: all numeric stats and heuristic cards (topics, unique prompt, persona)
- `lib/text.ts`: stopwords and topic keyword lists (tune these!)
- `lib/percentile.ts`: the modeled "top X%" curve (constants are guesses; always labeled "estimated")
- `lib/narrative.ts`: the unlock prompt builder and reply parser
- `components/story/cards.tsx`: the card deck; add or reorder cards here
