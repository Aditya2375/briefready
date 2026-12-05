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
6. Every Unclear point has **Why this is vague, and what to ask for instead**: a plain reason plus two or three sentences the client could write instead, to copy and fill in.
7. **Save version** keeps the review in this browser. Reopen it later, and compare any two versions to see what moved from Missing to Confirmed, which answers came in and what was added or dropped.
8. **Export**: download one Markdown file (brief, checklist, questions, every point with the client's words, the original request), or print and save as PDF.
9. **Client questionnaire**: download one self-contained page with your open questions. The client types answers and sends back one block of text. Paste it into BriefReady and the answered points become Confirmed. A fingerprint in the block stops a reply written for one version of the request being applied to another.
10. **Scope guard**: paste a later message from the client. It lists new work, newly stated budget or dates, and numbers or dates that differ from what was agreed, and drafts a polite reply that quotes the client.

Nothing is sent anywhere. There is no server and no account. Work is stored only if you press Save version, and only in this browser's local storage.

## How it avoids inventing facts

- Points come from rules in `src/engine.ts`: pattern detectors for deliverables, features, quantities, dates, budgets, tools, responsibilities and audience, plus a lexicon of vague words and a fixed checklist of decisions per project type (website, store, app, design, video, document).
- Every Confirmed or Unclear point stores the exact quote and its character offsets. `verifyItems` re-checks that the quote sits at those offsets in the pasted text. A point whose quote cannot be found is downgraded to Unclear.
- Missing points come from the fixed checklist in code. They carry no quote.
- The brief builder reads Confirmed points only.
- Saved projects are validated on load. A damaged or hand-edited entry is dropped, never rendered.
- The client questionnaire escapes every string from the request and ships its own strict CSP (`default-src 'none'`), so it cannot call out.

## Tech

React 19, TypeScript, Vite, Vitest. Fonts (Newsreader, Inter Tight, IBM Plex Mono) are bundled through Fontsource, so the page makes no third-party requests. The page ships a strict Content Security Policy (`connect-src 'none'`).

```
npm install
npm run dev      # local dev server
npm test         # 66 tests: engine, explanations, saved projects, export, questionnaire, scope guard
npm run build    # type-check and build to dist/
```

See `ARCHITECTURE.md` for the design decisions and `CHANGES.md` for what changed from the Round 1 plan.

## Libraries and services

React, React DOM, Vite, TypeScript, Vitest, Fontsource (Newsreader, Inter Tight, IBM Plex Mono; SIL Open Font License). No templates, no boilerplate other than the standard Vite scaffold settings, no external APIs, no datasets, no AI model at runtime.

## Licence

MIT
