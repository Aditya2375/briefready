# BriefReady

Paste a vague project request. BriefReady shows what the client actually said, what is unclear, and what nobody decided. It drafts an editable brief and a list of questions to send back.

**Live:** https://aditya2375.github.io/briefready/

Built for CodeAstra India 2026, Round 2 (The Build).

## What it does

1. Paste a request (up to 12,000 characters) or load a sample, then press **Review request**.
2. The original text is shown with highlights. Every point is labelled:
   - **Confirmed**: stated outright, with the client's exact words quoted.
   - **Unclear**: vague, hedged, approximate, relative or contradictory wording, quoted and explained.
   - **Missing**: a decision every project of this type needs that the request never mentions.
3. Click a highlight or a card to link the quote to its point. Edit the wording, change a label, or type the client's answer to move a point to Confirmed.
4. The **brief** and the **deliverables checklist** are built from Confirmed points only. Open fields read "To be confirmed". Both are editable and copyable.
5. The **questions** are ordered by what blocks the work first. Edit them, then copy and send.

Nothing is sent anywhere. There is no server, no account and no storage.

## How it avoids inventing facts

- Points come from rules in `src/engine.ts`: pattern detectors for deliverables, features, quantities, dates, budgets, tools, responsibilities and audience, plus a lexicon of vague words and a fixed checklist of decisions per project type (website, store, app, design, video, document).
- Every Confirmed or Unclear point stores the exact quote and its character offsets. `verifyItems` re-checks that the quote sits at those offsets in the pasted text. A point whose quote cannot be found is downgraded to Unclear.
- Missing points come from the fixed checklist in code. They carry no quote.
- The brief builder reads Confirmed points only.

## Tech

React 19, TypeScript, Vite, Vitest. Fonts (Newsreader, Inter Tight, IBM Plex Mono) are bundled through Fontsource, so the page makes no third-party requests. The page ships a strict Content Security Policy (`connect-src 'none'`).

```
npm install
npm run dev      # local dev server
npm test         # engine tests
npm run build    # type-check and build to dist/
```

See `ARCHITECTURE.md` for the design decisions and `CHANGES.md` for what changed from the Round 1 plan.

## Libraries and services

React, React DOM, Vite, TypeScript, Vitest, Fontsource (Newsreader, Inter Tight, IBM Plex Mono; SIL Open Font License). No templates, no boilerplate other than the standard Vite scaffold settings, no external APIs, no datasets, no AI model at runtime.

## Licence

MIT
