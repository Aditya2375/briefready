# BriefReady

Paste a vague project request. BriefReady shows what the client actually said, what is unclear, and what nobody decided, then drafts the brief, the questions and an estimate you can defend.

**Live:** https://briefready.surge.sh
**Source:** https://github.com/Aditya2375/briefready

Built for CodeAstra India 2026 (team Do You Care). Round 1 was the plan, Round 2 was the build, and this is the finished product.

## The problem it takes on

Freelancers and small teams get project requests by chat and email. Those requests routinely leave out the pages, the features, who owns the content, the deadline and what "finished" means. When the builder guesses, the client and the builder walk away expecting two different products. The gap shows up later as rework, missed dates and arguments about scope.

BriefReady works on the step between receiving a vague request and starting work.

## What it does

1. **Paste one request.** The original words stay on screen, with highlights on every point it marks.
2. **Every point is labelled and quoted.** Confirmed, Unclear or Missing, each with the client's exact phrase and its position in the text. A verification pass re-checks every quote against the original and demotes any quote that is not there word for word.
3. **Vague wording becomes a question.** A hand-maintained lexicon ("modern", "quickly", "some", "similar to", "etc.") turns each vague term into a question a client can answer, with a plain explanation and sentences they could send back instead.
4. **Twelve decisions are checked.** Deadline, definition of done, pages or screens, features, content ownership, responsibilities, budget, revisions, hosting, approvals, after-launch support, formats.
5. **The brief, the checklist and the ranked questions** are built from confirmed points only. Anything unsettled reads "To be confirmed". All three are editable and copyable.
6. **Saved versions.** Keep a review in this browser, reopen any version, and compare two to see what moved from Missing to Confirmed and which answers came in.
7. **Export.** One Markdown file, or print to PDF. A client questionnaire page that the client fills in and sends back as one block of text, which BriefReady reads back in. A fingerprint in the reply stops answers written for one version being applied to another.
8. **Scope guard.** Paste a later message from the client. It lists new work, newly stated budget or dates, and numbers that differ from what was agreed, and drafts a polite reply that quotes the client.
9. **Hindi and Hinglish requests.** Requests written in Devanagari or romanised Hindi are read with the same evidence rules, and the explanation, the rewrites and the questions come back in the language the client used. The brief itself stays in English.
10. **Estimate breakdown.** The confirmed checklist becomes a work breakdown: you type your hourly rate and the hours per item, and BriefReady totals a range using a planning band you set. Items still to be confirmed are listed as excluded. No figure is invented, and every number is labelled an estimate to confirm.
11. **Thread mode.** Paste the whole email or chat thread. BriefReady shows which message first stated each point and which later message changed or dropped it, so scope drift points at a date and a sentence.

## The rule it lives by

No point can appear as **Confirmed** without a verbatim quote from the client's own words, and a verification pass re-checks every quote against the text. A quote that cannot be found is demoted to Unclear automatically. The same rule runs on Hindi text and on every message in a thread.

Nothing is filled in to look complete. A gap stays a gap and becomes a question. An estimate is never presented as a fact, and hours are never guessed on the freelancer's behalf.

## How it works

```
paste -> sanitize -> detectors -> merge / verify -> points
                                        |-> highlights on the original
                                        |-> brief (Confirmed only)
                                        |-> checklist (Confirmed only)
                                        |-> questions (open points, by priority)
                                        |-> estimate (your hours x your rate)
thread -> split into messages -> the same detectors per message -> what changed, and where
```

- **Rules, not a model call.** Each detector returns a span of the pasted text, so the quote is the evidence. The same request always gives the same review: no key, no server, no randomness, nothing to leak.
- **Spans first.** Highlights are built from the same offsets as the quotes, so what is highlighted is what is quoted.
- **Three labels with fixed meaning.** Confirmed means a concrete fact with no hedge nearby. Unclear means a vague term, a hedge, an approximate amount, a relative date, or two conflicting numbers. Missing means a checklist decision that nothing in the text settles.
- **Hindi and Hinglish** get their own lexicon and their own sentence handling. Devanagari has no word boundaries in a regular expression, so every match is checked against the characters either side; "मस्त" inside "नमस्ते" is not a point.
- **Thread mode** recognises Gmail and Outlook reply headers, "Original Message" separators and chat export lines. A reply quotes the message under it, so an email thread is read bottom-up; a chat thread is read in the order it was pasted. Dates are shown as written, never reinterpreted.

See `ARCHITECTURE.md` for the design decisions.

## What it does not do

- It does not write proposals, negotiate, or manage the project after kickoff.
- It does not guess. An unsettled decision is printed as "To be confirmed".
- It does not suggest hours or a rate for the estimate. Those are yours.
- It does not send anything anywhere. Copying, editing and downloading are yours.
- It does not store your request on a server, because there is no server.

## Privacy

There is no backend. Everything runs in the browser, the page ships a strict Content Security Policy (`connect-src 'none'`), and no request text leaves the page. Work is kept in this browser's local storage so a refresh does not lose it. There is no analytics and no third-party request: the fonts are bundled.

## Running it locally

```
git clone https://github.com/Aditya2375/briefready
cd briefready
npm install
npm run dev      # local dev server
npm test         # 98 tests
npm run build    # type-check and build to dist/
```

No environment variables, no keys, no services. `npm run build` writes a static site to `dist/` that any static host can serve.

## Repository layout

```
index.html          the page shell and its content security policy
src/engine.ts       the rule layer: detectors, classification, quote verification, checklist, brief, questions
src/explain.ts      why a point is vague, and what to ask for instead
src/hindi.ts        Devanagari and Hinglish lexicon, language detection, Hindi deliverables
src/thread.ts       splitting a thread into messages, and tracing what changed
src/estimate.ts     the work breakdown and the price range
src/scope.ts        the scope guard against a later client message
src/exporter.ts     Markdown, print layout, the client questionnaire and its reply
src/store.ts        saved projects, versions and the change log between them
src/autosave.ts     the work in progress, kept across a refresh
src/App.tsx         the interface
src/ErrorBoundary.tsx  a failed render says so instead of going blank
scripts/            the testing report generator
```

## Tests

`npm test` runs 98 tests: the engine and its quote verification, the explanations, saved projects (including damaged storage), the change log, Markdown export, the questionnaire round trip, the scope guard, Hindi and Hinglish detection and quoting, thread mode, and the estimate arithmetic and its error handling. Two suites generate hundreds of requests to prove quote offsets never break.

`TESTING.md` holds the generated sample runs, the thread-mode run, the manual browser checks and what is still imperfect.

## Limits

English, Hindi and Hinglish. The rules are tuned for freelance-style requests, so unusual phrasing can be missed; anything missed shows up as Missing or not at all, never as a false Confirmed. Thread mode reads the formats listed above; a thread pasted as plain paragraphs is treated as one message and says so. Saved work lives in one browser.

## Licence

MIT. See `LICENSE`.
