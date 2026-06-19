# Goblins Auto-Grader

An auto-grader built for the Goblins take-home. A teacher makes a math
assignment, students solve it on a whiteboard, and an AI model grades the work.

**Live:** https://goblins.rachitshah.dev

The reasoning behind the product and infra calls is in [product.md](product.md)
and [infra.md](infra.md); the bigger architecture decisions are written up in
[docs/adr/](docs/adr).

## What's in

- **Teacher:** create an assignment, add questions, auto-generate a rubric (and edit it), publish, share a link + code.
- **Student:** join with just a name, write on a full-screen whiteboard, submit, see the score, move to the next one.
- **Grading:** a real multimodal model (Gemini 2.5 Flash via OpenRouter) reads the handwriting and grades against the rubric, with a confidence score. Low-confidence grades get flagged for the teacher.
- **Report:** teachers see everyone's grades and can override any of them.
- **Growth hooks:** "Open Goblins" / "unlock deeper analytics" buttons on the landing page, the student's finish screen, and the teacher report. This is a growth product, so nudging people toward the core Goblins app is the point — added on purpose.
- **Async pipeline:** submitting drops the work on a Postgres queue; a worker grades it in the background. Absorbs spikes, retries failed model calls, recovers stuck jobs.
- **Load testing:** re-runnable for free — see [load-test/](load-test).

## What I left out on purpose

- **No accounts or passwords.** Your name is your identity. Easy to demo; the tradeoff is two people with the same name share data.
- **No analytics dashboards.** That's the hook back into the full Goblins product, not something to rebuild here.
- **One grading worker deployed.** Scaling is mostly "run more workers" — I didn't, but the load-test write-up explains how.
- **Images live in Postgres.** Fine at this size; I'd move them to object storage before real scale.
- **The worker grades in batches, not a continuous stream.** It pulls a batch, waits for the slowest one to finish, then pulls the next — so a single worker isn't fully saturated.
- **Lots of scope for UI polishing**


## Running it

- It's already live at https://goblins.rachitshah.dev.
- Load test (free, self-contained): `brew install k6 && k6 run load-test/spike.js`.
- Deploying your own copy: [DEPLOY.md](DEPLOY.md).
