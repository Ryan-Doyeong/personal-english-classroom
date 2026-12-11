# Personal English Classroom

A daily English learning web app built for practicing real conversations with **Coach Sarah**.

## Features
- **Daily Class Log (`data/lessons.json`)**: Organized day by day so after every English session, Sarah appends a new lesson entry with your conversation, natural expression replacements, 2–3 alternative phrasings, and vocabulary notes.
- **Expression Upgrades**: Side-by-side comparison of *What You Said* → *Natural Replacement* + *2–3 Alternative Natural Phrases* + explanation & delivery tip + mastery tracker.
- **Vocabulary & Idioms**: Meaning, origin/nuance, pronunciation stress cues, and clickable audio examples.
- **Full Dialogue Script**: Chat-bubble transcript between Sarah and you with inline natural upgrades and full dialogue playback.
- **Live Practice Studio (Free Browser Speech)**:
  - **Listen / 0.75x Slow** via browser Web Speech Synthesis (no API key needed).
  - **Speak & Check** via browser Web Speech Recognition with word-by-word match scoring.
  - **Type to Practice** and **Daily Phrases Notebook** saved locally in `localStorage`.
- **Mobile & iPhone Ready**: Includes `manifest.webmanifest` so you, your wife, or friends can **Add to Home Screen** once deployed.

## Run Locally
```bash
cd /Users/admin/dev/personal-english-classroom
python3 -m http.server 8765
```
Then open `http://localhost:8765`.

## Deploy Online (Zero Build Step)
Because this is a pure static web app (`index.html`, `styles.css`, `app.js`, `data/lessons.json`), you can deploy the folder directly to **Cloudflare Pages**, **Vercel**, **Netlify**, or **GitHub Pages** with no build command and output directory `.`.

## Daily Update Workflow with Coach Sarah
After each daily English class, ask Sarah to add a new day object to the top of `lessons` in `data/lessons.json`.
