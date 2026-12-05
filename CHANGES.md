# Changes from the Round 1 plan

| Plan | Built | Why |
| --- | --- | --- |
| Next.js, React, Tailwind CSS | Vite, React, plain CSS | A static single page needs no server framework. Smaller bundle, simple free hosting on GitHub Pages. |
| Rule layer plus one language-model call that returns JSON with verbatim quotes | Rule layer only, with quote verification | A model call needs a secret key behind a server. The rule layer already covers the workflow and gives repeatable results. The quote check stayed. |
| Deploy on Vercel | GitHub Pages | Free, no build minutes, deploys from a branch. |
| Feedback from a few real freelancers | Not yet done | Planned for Round 3 once the three improvements are in. Round 2 includes automated tests with realistic requests instead. |
| Resolve-and-regenerate loop | Built | Type the client's answer on a point, the brief and questions update. |

## Planned for Round 3

1. A short explanation and example rewrite for every vague term.
2. Saved brief history in the browser.
3. Export to Markdown and PDF.

## Round 2 polish
- Highlights render as solid spans, so overlapping marks no longer look split mid-word.
- Cards are keyboard focusable and open on focus.
- Engine: responsibility verbs, more date forms, thousands separators, languages, integrations, reminders, "X or Y" budgets flagged Unclear.
- TESTING.md: nine sample requests run through the engine by `scripts/testing-report.ts`.

## Round 2 hardening
- Acronyms keep their capitals (SEO, UPI, KYC, RBI).
- "Like Stripe" is a reference, not a payment tool. A supplied logo ("Logo is done") is not a deliverable. "For our SaaS" is context. Blog posts are a document.
- New readings: "Timeline: 3 months", "Deadline: 20 Dec", sign-off and supplied-API responsibilities, word counts, biometric and KYC, compliance, music, mobile-friendly, Calendly and similar tools.
- Audience spans stop at filler words ("asap", "pls").
- 33 tests, including 411 generated requests that must never break quote offsets or segment coverage (`src/robustness.test.ts`) and a regression file for each bug above.
