# Architecture Essentials
- **Stack:** React Native + TypeScript + `llama.rn` (`Qwen1.5-0.5B-Chat-Q4_K_M.gguf`) + local SQLite (`op-sqlite`). No cloud APIs, no auth, no Expo.
- **Two Distinct UIs:** `InputScreen` (minimal voice capture, zero lists visible) and `OutputScreen` (3-section execution dashboard). Never mix capture and backlog views.
- **One-Way Block State Machine:** `Block 1 (task) -> Block 2 (habit) -> Block 3 (note) -> OutputScreen`. Disable backward navigation to locked blocks.
- **Stateless LLM Prompts:** Always clear the `llama.rn` KV-cache between blocks. Never let `Qwen1.5-0.5B` control block transitions—TypeScript owns state.
- **STT Rule:** `whisper.cpp` only. `SpeechRecognizer` disallowed — may route audio to cloud and violates §8.4 of `security/security-privacy-spec.md`.
- **Constrained Extraction:** Always enforce GBNF/JSON schema (`{"items": ["string"]}`) + regex sentence-splitter fallback.
- **Atomic Persistence:** UI screens never run raw SQL. All DB writes go through `src/db/repository.ts` using atomic transactions on block lock.
- **Naming:** `PascalCase.tsx` for screens/components, `camelCase.ts` for services/repositories, `snake_case` for SQLite tables and columns.