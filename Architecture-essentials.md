# Architecture Essentials

Read `Architecture.md`, `PRD.md`, and `security/security-privacy-spec.md` before writing code. This file is a pointer index — canonical facts live in those docs.

- **Stack:** see `Architecture.md` §Tech Stack & Decisions. No cloud APIs, no auth, no Expo.
- **Two Distinct UIs:** see `Architecture.md` §Data Flow. Capture and backlog views never mix.
- **One-Way Block State Machine:** see `Architecture.md` §Data Flow step 1. TypeScript owns transitions.
- **Stateless LLM Prompts:** see `Architecture.md` §Data Flow step 2. Clear KV-cache between blocks.
- **STT Rule:** `whisper.cpp` only. See `security/security-privacy-spec.md` §8.4.
- **Constrained Extraction:** see `Architecture.md` §Error Handling. GBNF + regex fallback.
- **Atomic Persistence:** see `Architecture.md` §Data Flow step 3 and `AGENTS.md` Rules. UI never imports SQLite directly.
- **Session Archival & Write Serialization:** see `security/security-decisions.md`.
- **Naming:** `PascalCase.tsx` for screens/components, `camelCase.ts` for services/repositories, `snake_case` for SQLite tables and columns. (Canonical location — do not duplicate.)
