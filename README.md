# LLM Wiki

A local-first knowledge-base app where Claude Code, launched through Ollama, maintains an Obsidian-style wiki from source documents. The project combines a Next.js console, a custom WebSocket bridge, local model execution, and a structured markdown vault.

The app is designed for personal research and project knowledge management: drop in documents, clip web pages, ask questions, and let the agent build, connect, lint, and repair the wiki over time.

## Table Of Contents

- [What This App Does](#what-this-app-does)
- [Core Concepts](#core-concepts)
- [Architecture](#architecture)
- [Repository Layout](#repository-layout)
- [Requirements](#requirements)
- [Quick Start](#quick-start)
- [Configuration](#configuration)
- [Running The App](#running-the-app)
- [Using The Console](#using-the-console)
- [Vault Workflow](#vault-workflow)
- [WebSocket Bridge](#websocket-bridge)
- [Local APIs](#local-apis)
- [Scripts](#scripts)
- [Security And Data Notes](#security-and-data-notes)
- [Troubleshooting](#troubleshooting)
- [Development Notes](#development-notes)

## What This App Does

LLM Wiki is a local "agent brain" for an Obsidian vault. It provides a browser UI for chatting with Claude Code and uses that agent to maintain the repository's `vault/` folder.

Primary capabilities:

- Chat with Claude Code through a local WebSocket bridge.
- Run Claude Code through `ollama launch claude --model <model>`.
- Keep source documents in `vault/sources/` as immutable inputs.
- Generate and maintain wiki pages in `vault/pages/`.
- Maintain source-derived tag nodes in `vault/pages/nodes/tags/`.
- Update `vault/index.md` and append to `vault/log.md` after knowledge-base changes.
- Upload PDFs, Office documents, spreadsheets, text, markdown, and images into the vault.
- Clip web pages into `vault/sources/`, including downloaded attachments where supported.
- View vault health, files, graph links, sessions, run events, traces, and agent settings.
- Run source watching and scheduled vault linting from the Automations panel.

The app intentionally stays local. It assumes local Ollama models and local files, not hosted LLM APIs.

## Core Concepts

### Frontend Console

The UI lives in `frontend/` and is built with Next.js, React, Tailwind CSS, shadcn-style components, and a custom Node server. The main app renders a multi-panel console with these views:

- Console: chat with the agent and stream responses.
- Dashboard: vault health, recent activity, linked pages, and session stats.
- Vault: browse and preview markdown files from the vault.
- Graph: visualize wiki pages and `[[wiki-link]]` relationships.
- Sessions: list resumable Claude Code sessions.
- Automations: upload documents, web-clip URLs, enable source watching, and schedule lint audits.
- Settings: adjust permission mode, appended system prompt, allowed tools, and disallowed tools.

### WebSocket Bridge

The custom server in `frontend/server.ts` serves the Next.js app and owns a WebSocket endpoint at `/ws`. Browser events are serialized as typed protocol messages and routed to a `ClaudeSession`.

The bridge handles:

- spawning the local Ollama/Claude Code process,
- streaming text and reasoning deltas back to the browser,
- routing permission prompts through the UI when configured,
- saving image attachments,
- saving uploaded documents into `vault/sources/`,
- clipping web pages into source files,
- listing local Ollama models,
- listing resumable Claude Code sessions,
- exposing read-only vault API endpoints for the UI.

### Claude Code Brain

The root `CLAUDE.md` defines the agent contract. It tells Claude Code how to ingest sources, write pages, cite facts, keep links healthy, update the index, append the log, and avoid unsupported claims.

Important rule: `vault/sources/` is treated as the immutable source of truth. The agent should read sources but not modify them.

### Obsidian Vault

The vault is the durable knowledge base. It uses markdown, YAML frontmatter, and wiki links so it can be opened directly in Obsidian while also powering the in-app vault browser and graph view.

## Architecture

```text
Browser UI
  |
  | WebSocket events
  v
Custom Next.js server (frontend/server.ts)
  |
  | spawns
  v
ollama launch claude --model <local-model> -- <claude-code-args>
  |
  | reads/writes according to CLAUDE.md
  v
vault/
  sources/      immutable source inputs
  pages/        maintained wiki pages
  attachments/  local images and binary attachments
  index.md      page catalog
  log.md        append-only operation log
```

The bridge also exposes local HTTP endpoints under `/api/vault/*` for the dashboard, vault browser, and graph visualization.

## Repository Layout

```text
.
|-- CLAUDE.md                  # Agent operating contract for the wiki brain
|-- README.md                  # Project documentation
|-- package.json               # Root package metadata
|-- pages/                     # Extra standalone page content
|-- frontend/
|   |-- app/                   # Next.js App Router entry points
|   |-- components/            # Console, layout, chat, vault, graph, UI components
|   |-- hooks/                 # React hooks for bridge, state, shortcuts, viewport
|   |-- lib/                   # Bridge protocol, Claude session, vault API, utilities
|   |-- scripts/               # Maintenance scripts
|   |-- server.ts              # Custom Next.js + WebSocket server
|   |-- package.json           # Frontend app scripts and dependencies
|   `-- .env.example           # Example local runtime config
`-- vault/
    |-- sources/               # Immutable source documents
    |-- pages/                 # LLM-maintained wiki pages
    |   `-- nodes/tags/        # Source-derived tag node pages
    |-- attachments/           # Downloaded images and uploaded attachments
    |-- index.md               # Content catalog
    |-- log.md                 # Append-only operation log
    `-- .obsidian/             # Obsidian configuration
```

Generated folders such as `node_modules/`, `frontend/.next/`, local `.env` files, `.cursor/`, and zip archives are ignored.

## Requirements

- Windows, macOS, or Linux. The current project was developed on Windows.
- Node.js 20 or newer.
- npm.
- Ollama installed locally.
- A local model pulled in Ollama, for example `gemma4:latest` or another model available on your machine.
- A working `ollama launch claude --model <model>` command for Claude Code execution.

Check the local model list with:

```powershell
ollama list
```

## Quick Start

Clone the repository:

```powershell
git clone https://github.com/ppanchal5698/wisdom-graph-llm-wiki.git
cd wisdom-graph-llm-wiki
```

Install frontend dependencies:

```powershell
cd frontend
npm install
```

Create a local environment file:

```powershell
Copy-Item .env.example .env
```

Edit `.env` if your model, workspace path, or vault path differs from the defaults.

Start the app:

```powershell
npm run dev
```

Open:

```text
http://localhost:3000
```

## Configuration

The app reads environment variables from `frontend/.env`. The committed `frontend/.env.example` shows the common settings.

### Common Variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP and WebSocket server port. |
| `HOSTNAME` | `0.0.0.0` | Server bind host. |
| `OLLAMA_CLAUDE_MODEL` | `gemma4:latest` | Ollama model used by the Claude Code process. |
| `CLAUDE_MODEL` | unset | Fallback model if `OLLAMA_CLAUDE_MODEL` is not set. |
| `CLAUDE_WORKSPACE` | parent of `frontend/` | Workspace root passed as Claude Code's working directory. |
| `CLAUDE_VAULT` | `<workspace>/vault` | Vault root used by the UI and bridge. |
| `CLAUDE_CONFIG_DIR` | platform default | Optional Claude Code config/session directory. |
| `CLAUDE_PERMISSION_MODE` | `default` | Default permission mode for Claude Code. |

### Advanced Variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `CLAUDE_MAX_TURNS` | `60` | Max turns passed to Claude Code. |
| `CLAUDE_LOOKUP_RESULTS` | `6` | Number of vault lookup matches injected for relevant prompts. |
| `CLAUDE_RULES_FILE` | `CLAUDE.md` | Rule file appended to prompts. |
| `CLAUDE_PERMISSION_PROMPT` | `off` | Set to `mcp` to route tool approval prompts through the UI permission dialog. |

Permission modes available in the UI:

- `default`: prompt for risky actions.
- `acceptEdits`: auto-approve file edits.
- `plan`: plan-only mode.
- `bypassPermissions`: approve everything.

Use permissive modes carefully because the agent can edit local files.

## Running The App

Development server with file watching:

```powershell
cd frontend
npm run dev
```

Production-style build and start:

```powershell
cd frontend
npm run build
npm run start
```

The server prints both the HTTP URL and WebSocket URL when ready.

## Using The Console

### Chat

Use the Console view to send prompts to Claude Code. The UI streams assistant text, reasoning deltas, tool events, trace events, and run summaries.

The bridge automatically:

- adds the workspace rules from `CLAUDE.md`,
- sends the workspace as Claude Code's current working directory,
- resumes a selected session when requested,
- displays latency, tool activity, and errors in the inspector.

### Dashboard

The Dashboard summarizes:

- number of source files,
- number of wiki pages,
- number of attachments,
- number of wiki links,
- orphan page count,
- recent log entries,
- most-linked pages,
- current browser session stats.

### Vault Browser

The Vault view loads the local vault tree from `/api/vault/tree` and previews markdown files through `/api/vault/file`.

Only files inside the configured vault root can be opened. Large files are rejected for preview.

### Graph

The Graph view reads `/api/vault/graph` and renders page nodes plus wiki-link edges. Node groups are based on page frontmatter type, such as `source`, `concept`, `entity`, `synthesis`, `tag`, and `index`.

### Sessions

The Sessions view lists Claude Code sessions associated with the workspace so previous conversations can be resumed.

### Automations

The Automations view includes:

- Source watcher: watches `vault/sources/` and triggers ingest when new files appear.
- Scheduled lint: periodically asks Claude Code to audit the vault.
- Web clip: fetches an HTTP(S) page into `vault/sources/` and optionally ingests it.
- Document upload: saves supported files to `vault/sources/` and optionally ingests them.

Supported upload extensions:

```text
.pdf, .xlsx, .xls, .csv, .png, .jpg, .jpeg, .tiff, .tif, .webp, .docx, .doc, .txt, .md
```

Each uploaded source is limited to 50 MB.

### Settings

The Settings view controls:

- permission mode,
- appended system prompt,
- allowed tools,
- disallowed tools.

For ingest and lint prompts, the bridge adds extra tool restrictions so vault maintenance follows the root `CLAUDE.md` workflow.

## Vault Workflow

The intended lifecycle is:

1. Put source material in `vault/sources/`.
2. Ask the app to ingest sources, or enable auto-ingest from uploads, web clips, or the source watcher.
3. Claude Code reads the source, creates or updates pages in `vault/pages/`, creates tag nodes, links related pages, updates `vault/index.md`, and appends `vault/log.md`.
4. Ask questions through the Console. Claude Code reads `vault/index.md` first, then relevant pages, then answers from the vault.
5. Run lint/audit periodically to detect broken links, stale claims, missing citations, contradictions, or orphan pages.

### Vault Conventions

Every page in `vault/pages/` should have YAML frontmatter:

```yaml
---
title: Page Title
type: source | concept | entity | synthesis | tag | index
tags: [example]
sources: [source-file.md]
status: draft | active | stale | needs-verification
created: YYYY-MM-DD
updated: YYYY-MM-DD
---
```

Facts should cite source files in page text. Unsupported claims should be marked `needs verification`.

## WebSocket Bridge

The browser connects to:

```text
ws://localhost:3000/ws
```

Client event types include:

- `message`
- `stop`
- `reset`
- `setOptions`
- `permission_response`
- `web_clip`
- `document_upload`
- `list_models`
- `list_sessions`
- `set_automation`
- `reset_vault`

Server event types include:

- `connected`
- `session`
- `run_start`
- `text_delta`
- `thinking_delta`
- `assistant_message`
- `tool_event`
- `trace_event`
- `permission_request`
- `models`
- `sessions`
- `automation_state`
- `clip_status`
- `upload_status`
- `result`
- `error`
- `done`
- `vault_reset`

The event schema is defined in `frontend/lib/ws-protocol.ts`.

## Local APIs

The custom server exposes read-only vault endpoints for the UI:

| Endpoint | Purpose |
| --- | --- |
| `GET /api/vault/tree` | Returns the vault directory tree. |
| `GET /api/vault/file?path=<vault-relative-path>` | Returns a markdown file preview. |
| `GET /api/vault/graph` | Returns wiki graph nodes and links. |
| `GET /api/vault/stats` | Returns vault health and activity metrics. |

There is also an internal permission endpoint:

| Endpoint | Purpose |
| --- | --- |
| `POST /__permission` | Used by the optional MCP permission prompt flow. |

The internal endpoint is for the bridge and should not be treated as a public API.

## Scripts

Run scripts from `frontend/`:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the custom Next.js + WebSocket development server. |
| `npm run build` | Build the Next.js app. |
| `npm run start` | Start the custom server in production mode. |
| `npm run next:dev` | Start the stock Next.js dev server without the custom WebSocket bridge. |
| `npm run next:start` | Start the stock Next.js production server. |
| `npm run lint` | Run ESLint. |

The custom bridge requires `npm run dev` or `npm run start`. The stock Next.js commands are useful only for UI-specific debugging.

## Security And Data Notes

- Real `.env` files are ignored. Commit only `.env.example`.
- `node_modules/`, `.next/`, local Cursor config, generated TypeScript build info, and local zip archives are ignored.
- Source uploads are written to `vault/sources/`.
- Image attachments are written to `vault/attachments/`.
- The app can execute local agent operations through Claude Code. Treat permission modes and allowed tools as powerful local controls.
- Web clipping is the only expected network-ingestion path. The broader runtime is intended to stay local.
- Do not place private credentials in source documents unless you are comfortable storing them in the local vault.

## Troubleshooting

### The UI Loads But Chat Does Not Respond

Check that the custom server is running with:

```powershell
npm run dev
```

The stock `next dev` command does not provide the `/ws` bridge.

### Ollama Model Not Found

List models:

```powershell
ollama list
```

Set `OLLAMA_CLAUDE_MODEL` in `frontend/.env` to a model that exists locally.

### Claude Code Process Fails To Start

Confirm this command works outside the app:

```powershell
ollama launch claude --model <your-model>
```

Also check `CLAUDE_CONFIG_DIR` if Claude Code needs a specific local config directory.

### Vault Appears Empty

Confirm `CLAUDE_VAULT` points at the expected `vault/` folder. If unset, the app defaults to `<workspace>/vault`.

### Uploaded File Is Skipped

The bridge only accepts supported extensions and rejects files over 50 MB.

### Lint Warnings

`npm run lint` may report React compiler warnings around synchronous state updates in effects or impure render calls. Warnings do not block the current build, but they should be reviewed before hardening the UI.

## Development Notes

- Keep source documents immutable in `vault/sources/`.
- After any vault content change, update `vault/index.md` and append `vault/log.md`.
- Prefer adding facts to existing pages instead of creating near-duplicate pages.
- Use `[[wiki-links]]` without `.md` extensions for graph connectivity.
- Keep environment-specific values in `frontend/.env`.
- The nested frontend Git metadata from initial local development is intentionally ignored as `frontend/.git-local-backup/`.

## Project Status

This repository currently contains the working local app, sample vault content, and source sprint/PRD documents. It is best treated as a local-first research and knowledge-management tool rather than a hosted SaaS application.
