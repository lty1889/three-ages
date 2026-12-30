# Three Ages — a council of your selves

[![Made with pollinations.ai](https://raw.githubusercontent.com/pollinations/pollinations/main/packages/ui/src/brand/badge-made-with.svg)](https://pollinations.ai/?ref=badge)

Ask one real-life question and hear three imagined versions of yourself
answer it together: you at **17** (hunger and courage), you at **38**
(costs and responsibilities), and you at **80** (what turned out to
matter). Each self hears the ones before and can push back. Then the table
closes with where all three agree, where they split, one small step for
this week, and a closing line from your 80-year-old self.

Built for the Pollinations community quest
[#23940 — A council of voices answers your question](https://github.com/pollinations/pollinations/issues/23940).

## How it works

- **Sign in and pay from your own balance.** The page uses the official
  Pollinations Connect drop-in (`<polli-connect>`, no App Key needed).
  Visitors approve a small budget ($1 cap, 7-day key, one model) on the
  Pollinations consent screen; the app reads the scoped key from the
  element and never asks for, shows, or stores a key.
- **Four text calls per council.** Each voice is one
  `POST https://gen.pollinations.ai/v1/chat/completions` call to
  `openai/gpt-5.4-nano` (`paid_only: false`, so quest credit works and a
  full council costs a fraction of a cent). Later voices see earlier
  answers. A fourth call returns the closing summary as JSON, which the
  app parses defensively.
- **Sample council.** "See a sample council" shows a complete built-in
  sample session with no sign-in and nothing billed, so anyone can see
  the full experience first.
- **Nothing stored.** No backend, no analytics, no local storage of
  questions or answers. The session lives in page memory; the connect
  element keeps its key in `sessionStorage` until the tab closes.
- **Errors in plain words.** 401/403 (sign-in refused), 402 (balance),
  429 (rate limit) and 5xx replies become short messages that say what to
  do next. One voice failing does not block the rest.
- **Copy transcript.** One click copies the question, all three voices
  and the closing summary as Markdown.

## Run it

Static files, no build step:

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

Or deploy the folder to any static host (GitHub Pages works as-is).

## Files

- `index.html` — page structure and the `<polli-connect>` element
- `style.css` — all styling
- `app.js` — voices, prompts, model calls, rendering (also exports its
  pure helpers for Node tests)
- `screenshot.png` — 16:9 screenshot of the app

## Notes

Three Ages is a thinking toy, not professional advice. The selves are
imagined; the app asks for no name, age or personal details.
