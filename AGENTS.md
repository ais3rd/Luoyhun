# AGENTS.md

## Before Writing Code
1. Read `Architecture-essentials.md` first.
2. For database, LLM inference, or state-machine changes, read the matching section in `Architecture.md` and `PRD.md`.

## Rules
- Never add cloud SDKs, login screens, folders, nested templates, or unsolicited motivational AI text.
- Never allow UI components to import SQLite directly; call functions from `src/db/repository.ts`.
- Run `npx tsc --noEmit` and project linter before finishing any task.
- If a requirement is ambiguous, ask instead of inventing extra features.