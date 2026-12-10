# Breakdown

**Ever wanted to learn how to dance?**

I did too. I taught myself from YouTube, but I kept practicing without knowing if I was getting any better. Nobody could tell me what was off in my fundamentals or how my moves actually looked.

That changed when I joined a breakdancing group in college. Having people who could see what I couldn't made my dancing improve faster than ever, and I realized how much a coach matters.

Not everyone has access to that, so I'm building Breakdown: an AI coach that watches you through your phone's camera and gives feedback on your moves, right when you need it.

It's FREE! But I need **YOU** to help improve the app. Try it, tell me what works and what doesn't, and help me make it better. I'm starting off with breaking but I want to expand to more dance styles: salsa, bachata, K-pop, hip-hop, krumping and popping and locking to name a few. 

Everyone starts somewhere. Start here.

Built for beginners who want feedback without dancing in front of a crowd. It needs only the phone you already own. Wearable sensors are an optional extra(Still WIP, trying to build a light, comfortable tracking device) 

**Demo clip: coming.** 

## Quick start

Needs Python 3.12 and Node.js 20+.

```bash
# backend
cd backend && python3 -m venv .venv && source .venv/bin/activate
python -m pip install -r requirements.txt && cd ../frontend && npm install && cd ..

# then, from the repo root, run backend and frontend together
./dev.sh
```

Open http://localhost:5173. Without an `ANTHROPIC_API_KEY` in `.env` the coach uses templated lines, and without the Kokoro model files it shows captions and no voice. See `.env.example` for settings.

**On a phone.** Phone browsers need HTTPS for the camera, so use a tunnel. Set `ACCESS_TOKEN` in `.env` first, because the tunnel is public while it runs, then run `./dev.sh --tunnel` and scan the QR code it prints. Do not share that link. Full steps and a test checklist are in [`docs/DEMO.md`](docs/DEMO.md).

Tests: `pytest`.

## What works today

| Area | Status |
|---|---|
| Pose tracking, move matching and scoring against 10 reference moves | EXISTS |
| Debrief after each attempt, result card, replay the mistake | EXISTS |
| Spoken coach audio streamed to the phone | EXISTS, not verified on an iPhone |
| Ask the coach by typing or push-to-talk (local speech to text) | EXISTS, not verified on a device |
| Grounding guard on every coach reply, with a labeled eval | EXISTS |
| Second screen at `/view` | EXISTS |
| Wearable IMU freeze grading | EXISTS, prototype |
| Dance-only chat rule, replay controls, per-move coaching notes | PROPOSED, in open pull requests |
| Session history and progress tracking | PROPOSED |

## Learn more

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): how it works and why
- [`docs/PRODUCT_SPEC.html`](docs/PRODUCT_SPEC.html): goals, requirements, milestones
- [`docs/DEMO.md`](docs/DEMO.md): phone demo steps
- [`firmware/README.md`](firmware/README.md): optional wearable sensors

MIT license.
