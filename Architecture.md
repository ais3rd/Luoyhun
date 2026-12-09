# Architecture — Voice Accountability Brain Dump

## Tech Stack & Decisions
- **Frontend:** React Native + TypeScript — enables native Android microphone/filesystem access with strict type safety across state transitions.
- **Local LLM Engine:** `llama.rn` (`llama.cpp` bindings) running quantized `Qwen1.5-0.5B-Chat-Q4_K_M.gguf` (~400 MB) — zero API cost, complete offline privacy, and fast local inference.
- **Structured Output Enforcement:** GBNF grammar / JSON schema constraint (`{"items": ["string"]}`) on extraction calls — prevents the 0.5B model from returning conversational filler or broken JSON.
- **Speech-to-Text (STT):** Local on-device `whisper.cpp` only — zero-latency transcription with an inline text-input fallback if mic permissions fail. (`SpeechRecognizer` disallowed per `security/security-privacy-spec.md` §8.4.)
- **Local Database:** `op-sqlite` — atomic transactional writes when locking blocks and relational separation between sessions and items. (Bare RN; no Expo. SQLCipher planned per `security/security-decisions.md`.)
- **Backend / Auth:** None for v1 — single-user local-first architecture removes network failure modes and auth complexity.

## Data Models & Relationships
`dump_sessions` (1) ──▶ (Many) `captured_items`

1. **`dump_sessions`**
   - `id` (TEXT PK, UUID)
   - `started_at` (TEXT, ISO-8601)
   - `completed_at` (TEXT, Nullable)
   - `current_block` (INTEGER: `1` = Tasks, `2` = Habits, `3` = Notes, `4` = Finished)
   - `status` (TEXT: `'active' | 'abandoned'` — archived sessions excluded from OutputScreen)
   - `raw_transcript_b1`, `raw_transcript_b2`, `raw_transcript_b3` (TEXT, Nullable backups)

2. **`captured_items`**
   - `id` (TEXT PK, UUID)
   - `session_id` (TEXT FK -> `dump_sessions.id`)
   - `category` (TEXT Enum: `'task' | 'habit' | 'note'`)
   - `content` (TEXT)
   - `is_completed` (INTEGER: `0 | 1`)
   - `last_completed_date` (TEXT, Nullable `YYYY-MM-DD`)
   - `created_at` (TEXT, ISO-8601)

Session archival, single-active-session invariant, and write serialization: see `security/security-decisions.md`.

## Data Flow & State Boundaries
1. **Capture Flow (`InputScreen`):** TypeScript state machine controls `current_block` (`1 -> 2 -> 3`). When the user taps "Lock & Next", the active transcript is sent to `BlockExtractionController`.
2. **Stateless Block Isolation:** Before running any prompt for a new block, the controller resets/clears the `llama.rn` KV-cache so context never bleeds across blocks.
3. **Commit-on-Lock Transaction:** Extracted strings are mapped strictly by block (`1 -> 'task'`, `2 -> 'habit'`, `3 -> 'note'`) and written to SQLite in a single transaction *before* advancing `current_block`.
4. **Execution Flow (`OutputScreen`):** On focus, `resetDailyHabits(today)` resets `is_completed = 0` for `'habit'` rows where `last_completed_date < today`. `'task'` rows stay completed permanently; `'note'` rows render without checkboxes.

## Error Handling & Graceful Degradation
- **LLM JSON Failure:** If `Qwen1.5-0.5B` fails grammar decoding or times out (>5s), fall back to deterministic regex splitting on sentence boundaries/conjunctions so zero user input is lost.
- **STT / Mic Failure:** Immediately expose an inline text input box on `InputScreen` so the user can type answers and finish the block.
- **App Killed Mid-Session:** Because each block commits atomically upon locking, completed blocks remain saved in SQLite.

## What We Decided Against (and Why)
- **Single-prompt multi-turn LLM state:** Rejected because 0.5B parameter models lose instruction adherence over long contexts; isolated per-block prompts keep accuracy high.
- **Cloud LLM APIs:** Rejected to eliminate latency, recurring token costs, and offline failure.

Security & privacy spec: see security/security-privacy-spec.md