# AGENTS.md

## Before Writing Code
1. Read `Architecture-essentials.md` first.
2. For database, LLM inference, or state-machine changes, read the matching section in `Architecture.md` and `PRD.md`.

## Rules
- Never add cloud SDKs, login screens, folders, nested templates, or unsolicited motivational AI text.
- Never allow UI components to import SQLite directly; call functions from `src/db/repository.ts`.
- Run `npx tsc --noEmit` and project linter before finishing any task.
- If a requirement is ambiguous, ask instead of inventing extra features.
- If your change alters a schema, API, stack choice, or rule described in `Architecture.md`, `Architecture-essentials.md`, `PRD.md`, or `security/security-privacy-spec.md`, update the doc in the same commit. A commit that leaves docs stale is incomplete. If a requirement is ambiguous or a doc contradicts a committed decision, stop and ask.