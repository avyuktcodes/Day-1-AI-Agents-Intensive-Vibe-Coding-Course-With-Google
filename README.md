# Arcane Survivor

A highly polished, full-stack dark fantasy bullet-hell survival arcade game built with React, HTML5 Canvas, and a custom Node/Express backend. 

## Features

- **Custom Deterministic Game Loop**: Powered by `requestAnimationFrame` for smooth performance without React rendering bottlenecks.
- **Web Audio API Synthesizer**: Custom retro sound effects dynamically generated using oscillators, gain nodes, and frequency slides.
- **AI Death Coach**: A Gemini-powered backend service that generates witty, dark-fantasy themed feedback based on your final score and the exact cause of your demise.
- **Immersive UI**: Themed with Tailwind CSS, featuring glowing text shadows, atmospheric overlays, and dynamic HUD updates.
- **Dynamic Entities**: Progressively difficult enemies, boss encounters (Void Sentinel), and a fully fleshed-out spell and loot system.

## Setup & Local Development

1. Install dependencies:
   ```bash
   npm install
   ```

2. Set up your environment variables:
   Copy `.env.example` to `.env` and add your **Gemini API Key**.
   ```bash
   cp .env.example .env
   ```

3. Start the development server:
   ```bash
   npm run dev
   ```

4. Open your browser and navigate to the local URL (typically `http://localhost:3000`).

## Build for Production

To build the optimized client-side SPA and bundle the Express backend:

```bash
npm run build
npm start
```

## Tech Stack
- Frontend: React 19, TypeScript, HTML Canvas, Tailwind CSS V4
- Backend: Express, Node.js, @google/genai SDK
- Build Tool: Vite & esbuild
