# Agent Instructions for tag-search

## Project Overview

A Trilium widget that provides tag-based note search. Frontend-only, no build tools, no dependencies.

## Key Files

- `html/template.html` — Widget HTML + CSS
- `html/script.js` — All JavaScript logic
- `tag-search-config.jsonc` — Runtime configuration
- `AGENTS.md` — This file

## Commands

### Lint / Typecheck

This project has no lint or typecheck commands configured. It's a standalone HTML/JS widget with no build tooling.

## Architecture

- **Backend calls**: Use `api.runOnBackend()` with `api.sql.getRows()` for SQL queries and `api.searchForNotes()` for search
- **Frontend**: Vanilla JS, no framework. DOM manipulation via `document.getElementById` / `createElement`
- **Storage**: `localStorage` for search history (`tagSearchHistory_v2`)
- **Config**: Read from `tag-search-config.jsonc` at widget init

## Code Conventions

- ES5 compatible syntax (no arrow functions, `let`/`const`, template literals)
- `var` for all variables
- Function expressions with `function` keyword
- No semicolons omitted
- BEM-like class naming with `tag-` prefix
- Error handling via try/catch with console.error fallback to empty arrays

## Trilium API Notes

- `api.runOnBackend(fn, args)` — Execute function on server, receives serializable args
- `api.sql.getRows(query)` — Run raw SQL (server-side only)
- `api.searchForNotes(query)` — Use Trilium search syntax
- `api.activateNote(noteId)` — Navigate to note
- Widget uses `api` global object (Trilium-provided)
- `api.getConfig()` / `api.getConfigKey()` — Read widget config
