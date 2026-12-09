# Security Decisions

## Encryption
- Planned path: SQLCipher via op-sqlite.
- Plaintext-DB fallback: NOT accepted.
- Deferred to native milestone (see native-tasks.md).

## Crash Logs
- Policy: none. No silent telemetry. No auto-upload.

## Session Abort Policy
- Prior incomplete session (current_block < 4) archived as status='abandoned' + completed_at set.
- Invariant enforced by partial unique index ON (current_block < 4) WHERE current_block < 4. Multiple archived sessions permitted.

## STT Locality
- whisper.cpp or verified on-device recognizer only.
- Network-backed STT disallowed unless disclosed. Enforced by lint guard (AC #8).

## Data Retention
- Wipe-all-data available in v1. Per-session delete in v1.
- No infinite silent retention.

## Deferred Items
- DB encryption at rest (AC #1)
- Backup exclusion rules (AC #2)
- Real .gguf load + runtime hash gate (AC #7 runtime)
- STT runtime audio-artifact scan (AC #9 runtime)
- App-switcher blur
- Keychain/Keystore secure store
All tracked in native-tasks.md.
