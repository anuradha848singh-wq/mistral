# Mistral Chat

A minimal chat web app powered by the [official Mistral TypeScript SDK](https://github.com/mistralai/client-ts) and the `mistral-small-latest` model. The API key stays on the server and is never exposed to the browser.

## Setup

```bash
npm install
export MISTRAL_API_KEY="your-api-key-here"
```

Get an API key at <https://console.mistral.ai>.

## Run

```bash
npm start        # or: npm run dev (auto-reload)
```

Open <http://localhost:3000>.

## How it works

- `server.ts` — Express server that serves `public/` and exposes `POST /api/chat`. It forwards the conversation to `client.chat.complete({ model: "mistral-small-latest", messages })` using the `MISTRAL_API_KEY` from the environment.
- `public/` — the chat UI (plain HTML/CSS/JS, no framework).

Environment variables:

| Variable | Required | Description |
| --- | --- | --- |
| `MISTRAL_API_KEY` | yes | Server-side Mistral API key |
| `PORT` | no | Port to listen on (default `3000`) |
