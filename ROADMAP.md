# Roadmap

Where BriefReady goes next, in the order it would be built. Each item says who it is for and what it takes.

## Shipped for Round 3

- Hindi and Hinglish requests, with explanations and rewrites in the client's language.
- Estimate breakdown from the confirmed checklist, with a planning band the freelancer sets.
- Thread mode: which message first stated each point, and which later message changed or dropped it.

## Next: the freelancer's own history (1-2 months)

**What.** A local record of the estimates that came true: hours entered, hours actually spent, per kind of work. The estimate panel then shows the freelancer their own average instead of a band they picked.
**Who.** A solo freelancer quoting the same kind of work for the fifth time.
**What it takes.** A small store next to the existing one, an input for actual hours, and a summary line in the estimate. No account, no server, still one browser.

## Then: the client's side of the loop (2-3 months)

**What.** The questionnaire page already collects answers. Turn it into a link the freelancer can send, with the answer block returning as a short code instead of a pasted blob.
**Who.** Freelancers whose clients work on a phone and will not paste text into a desktop page.
**What it takes.** A static page that encodes answers into the URL fragment, so the answers still never touch a server, plus decoding on return. The fingerprint check already exists.

## Then: multi-request projects (3-6 months)

**What.** One client, several requests over months, and a running agreement: which points are settled, which are still open, what changed between them. Thread mode already reads a sequence; this makes the sequence the unit of work.
**Who.** A freelancer with retainer clients who send a new request every few weeks.
**What it takes.** Projects that hold several reviews, the change log generalised across them, and a way to carry confirmed points forward without copying them by hand.

## Later: the other side of the table (6-12 months)

**What.** A read-only view a client can open to see the brief as it stands: what is confirmed, what is still open, what it will cost. Today the client only receives files.
**Who.** Clients who want to check the scope without a call.
**What it takes.** A shareable static page built from the same data, with the same rule that nothing appears as confirmed without their own words beside it. This is the first feature that needs a place to put a file, so it is last on purpose.

## Deliberately not planned

- **A model call inside the product.** It would need a key in a public page or a server, and it would make the same request give different answers. The whole promise is that a point is only as good as the words quoted under it.
- **Accounts, teams and billing.** Every one of them turns a private, offline tool into something that has to be trusted with other people's data.
- **Automatic price suggestions.** The hours are the freelancer's own judgement; a tool that guesses them would be inventing the one number that has to be true.
