<p align="center"><img src="frontend/web/public/icons/icon-192.png" width="96" height="96" alt="Slate" /></p>

<h1 align="center">Slate</h1>

<p align="center">A local-first whiteboard for diagrams, sketches and architecture, with diagrams as code and an AI copilot built in.</p>

<p align="center"><a href="https://niraj-rai.github.io/slate/"><b>Open Slate</b></a></p>

---

Slate runs entirely in your browser. Boards are saved on your device, nothing needs an account, and it keeps working offline once it's open.

## What it does

- **Sketch and diagram**: shapes, arrows that stay connected, text, sticky notes, frames, freehand drawing that snaps to neat shapes when you hold still at the end of a stroke, a hand-drawn or a clean look, and themes for both.
- **Diagrams as code**: write a flowchart, sequence diagram, ERD or swimlane as text and see it drawn; every diagram keeps its code, so you can change it later either way. Mermaid, draw.io and Excalidraw files import too.
- **Copilot**: ask the Copilot agent about your board, or have it draw a diagram for you. In Auto mode the diagram is drawn on the board as Copilot writes it. Copilot runs on Claude with your own Anthropic API key, which stays in your browser and is sent only to Anthropic.
- **27,000+ icons**, including AWS, Azure, Google Cloud and brand icons, for architecture diagrams.
- **Diagram guide**: what each common kind of diagram is for and how to read it, with an example you can insert.
- **Present** a board as slides, with a laser pointer whose colour and trail you choose.
- **Export** to PNG or SVG, and share a board as a link.
- **Nine languages**: English, Español, Français, Deutsch, Português (Brasil), 简体中文, 日本語, हिन्दी and العربية.

## Install it as an app

Slate is a progressive web app. In Chrome or Edge, choose **Install** in the address bar (or Slate's own menu); on iPhone and iPad, use **Share › Add to Home Screen**. The installed app opens in its own window and works offline.

## Run it yourself

You need Node.js 22 or newer.

```bash
npm install
npm run dev
```

Then open the address it prints. `npm test` runs the unit tests, `npm run test:e2e` the browser tests (after `npx playwright install chromium webkit`), and `npm run build` writes the site to `frontend/web/dist`. To serve it from a folder rather than a domain's root, set `VITE_BASE` when building, for example `VITE_BASE=/slate/ npm run build`.

The product's name, description and colours are in [`frontend/web/brand.json`](frontend/web/brand.json), and its mark is [`frontend/web/src/ui/Logo.tsx`](frontend/web/src/ui/Logo.tsx).

## How it's built

React and TypeScript with Vite. The editor draws boards on a canvas (Rough.js for the hand-drawn look), lays out diagrams from code with Dagre, and keeps boards in IndexedDB. `frontend/ui` holds the design-system pieces the Copilot panel and themes use.

## License

[GPL-3.0](LICENSE)
