# Claude Code WebSocket Frontend

This is a local Next.js frontend for chatting with Claude Code over a WebSocket bridge.
The browser sends prompts to `/ws`, the Node server runs `ollama launch claude`
with a local model, and response deltas stream back into the UI.

## Setup

Install dependencies:

```powershell
npm install
```

Ollama must be installed and the target local model must be available locally.
The default model is `gemma4:latest`.

## Run

Start the custom Next.js and WebSocket server:

```powershell
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The WebSocket endpoint is
served from `ws://localhost:3000/ws`.

## Quick Actions

The console includes document-agnostic quick action buttons for common wiki
workflows:

- `Ingest Sources`: asks Claude Code to inspect `vault/sources/`, find new or
  incomplete sources, update connected wiki pages in `vault/pages/`, and
  maintain `vault/index.md` and `vault/log.md`. Ingest also creates or updates
  source-derived tag nodes in `vault/pages/nodes/tags/` so shared terms become
  first-class graph connections.
- `Lint Knowledge`: audits source coverage, citations, links, contradictions,
  orphan pages, and missing concepts.
- `Explain Knowledge`: summarizes the current wiki and connects related
  concepts across documents.
- `Update Index/Log`: repairs table-of-contents and log consistency.
- `Repair Wiki`: fixes clear source-backed wiki issues.

Each button sends a prebuilt prompt through the same WebSocket message flow as
manual chat input.

For production-style startup:

```powershell
npm run build
npm run start
```

## Configuration

Optional environment variables:

- `PORT`: HTTP and WebSocket server port. Defaults to `3000`.
- `HOSTNAME`: bind hostname. Defaults to `0.0.0.0`.
- `CLAUDE_WORKSPACE`: working directory passed to Claude Code. Defaults to the
  parent folder of this app, `W:\Projects\LLM Wiki`.
- `CLAUDE_CONFIG_DIR`: Claude config directory used by the Ollama-launched
  Claude Code subprocess.
  Defaults to `C:\Users\pnpan\.claude`.
- `OLLAMA_CLAUDE_MODEL`: Ollama model passed to `ollama launch claude --model`.
  Defaults to `gemma4:latest`.
- `CLAUDE_MODEL`: optional fallback model value if `OLLAMA_CLAUDE_MODEL` is not set.
- `CLAUDE_PERMISSION_MODE`: one of `plan`, `default`, `dontAsk`, `auto`, or
  `acceptEdits`. Defaults to `default`.

## Notes

- This app uses a custom Node server because true WebSocket upgrade handling needs
  a long-lived process.
- The bridge uses Claude Code's `stream-json` output through `ollama launch claude`.
- The bridge passes `--max-turns`, configurable with `CLAUDE_MAX_TURNS` and
  defaulting to `60`.
- The default permission mode is `default`, so wiki lint/audit tasks execute directly.
- If you switch to a more permissive mode, Claude Code may request or perform more
  tool activity depending on your local Claude settings.
