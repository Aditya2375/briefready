# Changes from the Round 1 plan

| Plan | Built | Why |
| --- | --- | --- |
| Next.js, React, Tailwind CSS | Vite, React, plain CSS | A static single page needs no server framework. Smaller bundle, simple free hosting on GitHub Pages. |
| Rule layer plus one language-model call that returns JSON with verbatim quotes | Rule layer only, with quote verification | A model call needs a secret key behind a server. The rule layer already covers the workflow and gives repeatable results. The quote check stayed. |
| Deploy on Vercel | GitHub Pages | Free, no build minutes, deploys from a branch. |
| Feedback from a few real freelancers | Not yet done | Planned for Round 3 once the three improvements are in. Round 2 includes automated tests with realistic requests instead. |
| Resolve-and-regenerate loop | Built | Type the client's answer on a point, the brief and questions update. |

## Built after the first Round 2 submission

The three improvements first planned for Round 3 are done, plus one more.

1. Explanation and example rewrites for every vague term (`src/explain.ts`).
2. Saved projects in the browser, with versions and a change log between any two (`src/store.ts`, `src/Saved.tsx`).
3. Export: Markdown, print to PDF, and a client questionnaire page whose reply is read back in (`src/exporter.ts`).
4. Scope guard: compare a later client message with the confirmed brief (`src/scope.ts`).

## Built in Round 3

The three improvements named at the end of Round 2, all three delivered:

1. Hindi and Hinglish requests: detectors, vague-word lists and Devanagari deliverables, with the explanation, the rewrites and the questions in the client's language (`src/hindi.ts`).
2. Estimate breakdown: the confirmed checklist becomes a work breakdown with the freelancer's own rate and hours, a planning band, and everything still to be confirmed listed as excluded. No figure is invented (`src/estimate.ts`).
3. Thread mode: a whole email or chat thread is split into messages and each point shows which message first stated it and which later message changed or dropped it (`src/thread.ts`).

Also in Round 3: the work in progress survives a refresh (`src/autosave.ts`), a failed render shows a message instead of a blank page (`src/ErrorBoundary.tsx`), two Hindi samples, and 98 tests.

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
- 33 tests at that point, including 411 generated requests that must never break quote offsets or segment coverage (`src/robustness.test.ts`) and a regression file for each bug above.

## Round 2 additions
- 66 tests now. New files cover the explanations, saved projects (including damaged storage), the change log, Markdown export, questionnaire escaping and script validity, the reply round trip with its fingerprint, and the scope guard on odd input.
- The question list is built once (`questionList`) and feeds both the message text and the questionnaire, so they cannot drift apart.
- The Markdown export switches its code fence if the request contains triple backticks.
