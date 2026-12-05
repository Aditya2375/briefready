# Architecture

```
paste -> sanitize -> detectors -> merge/verify -> items
                                              |-> segments (highlighted original)
                                              |-> brief (Confirmed only)
                                              |-> checklist (Confirmed only)
                                              |-> questions (open points, by priority)
```

All of it runs in the browser in `src/engine.ts` (pure functions, no I/O). `src/App.tsx` holds the UI state. User edits live in React state only.

## Main decisions

**Rules, not a language model.** The product's core promise is that nothing is presented as fact unless the client said it. Rules make that checkable: each detector returns a span of the pasted text, so the quote is the evidence. A model call would need a secret key in a public page, would make results change between runs, and would need a server to hide the key. The Round 1 plan listed a model call as an addition. It was left out for these reasons.

**Spans first.** Every detector returns `[start, end)` offsets. `verifyItems` re-checks `text.slice(start, end) === quote`. Highlights are built from the same offsets, so what is highlighted is what is quoted.

**Three labels with fixed meaning.** Confirmed means a concrete fact with no hedge nearby. Unclear means a vague term (lexicon), a hedge ("maybe", "if possible"), an approximate or currency-less amount, a relative or event-based date, a named product used as a reference, or two conflicting numbers. Missing means a checklist decision with no Confirmed or Unclear point in the same field.

**One question per decision.** If an Unclear point already covers a field (for example "quickly" covers the deadline), the checklist does not add a second Missing point. Look-and-feel words are merged into one question.

**Project type changes the checklist.** A store is asked about payments. A logo or video is asked about formats and sizes. A website is asked about domain and hosting. Detected from the deliverable nouns.

**Brief from Confirmed points only.** `buildBrief` writes one section per field. A field with no Confirmed point reads "To be confirmed" and shows the client's unclear wording beside it. A client answer typed into the app moves a point to Confirmed and is marked "(client answer)" so it is never mistaken for the original request.

**Safe by construction.** React escapes all text. No `dangerouslySetInnerHTML`, no `eval`, no network calls. CSP: `default-src 'self'; connect-src 'none'`. Input is capped at 12,000 characters. Detector patterns avoid nested quantifiers; a test runs a pathological input under 2 seconds.

## Known limits

English text only. The rules are tuned for freelance-style requests. Clauses that need real understanding (sarcasm, long legal text) can be missed. Anything the rules miss shows up as Missing or is simply absent, never as a false Confirmed.

## Added after the first submission

**Saved work.** `src/store.ts` takes a storage object as an argument, so tests run with an in-memory one. Reads validate every field and drop anything malformed. Writes return false on a full or blocked store and the page says so instead of pretending. Limits: 30 projects, 25 versions each. The change log matches points by the client's words (or by the open decision's title), so a point keeps its identity when other points shift.

**Questionnaire loop.** The questionnaire is a single HTML string built in the browser and downloaded as a file. It has no external files, no forms and a CSP of `default-src 'none'`. Its script only copies text. The reply block starts with `BRIEFREADY REPLY v1 <fingerprint>`. The fingerprint hashes the request and the point ids and positions, not their labels, so answering points does not change it, but re-reviewing an edited request does. A mismatch is refused.

**Scope guard.** Runs the same engine on the later message and compares Confirmed points with the agreed ones. It lists; it never decides.

**Explanations.** One entry per vague-word rule, same order, with a test that fails if the two lists drift. Rewrites are templates with `<angle brackets>`. No figure or name is invented.
