# §8 Security & Privacy Requirements

## 8.1 Privacy Promise (User-Facing)
"Your thoughts never leave this phone. Audio is deleted instantly after transcription. Everything is stored only on this device, and you can wipe it all in one tap."

This is a testable claim, not marketing copy.

## 8.2 Threat Model
- In scope: lost/stolen device, cloud backup exfiltration, shoulder-surfing, app-switcher screenshots, nosy roommate, network observer, OEM/vendor STT routing.
- Out of scope (v1): rooted-device malware, forensic device seizure, screen recording, physical coercion.

## 8.3 Encryption & Storage
- DB encrypted at rest via SQLCipher (op-sqlite SQLCipher build) — planned path.
- Backup exclusion: Android allowBackup=false + dataExtractionRules; iOS isExcludedFromBackup on DB path. Restore-on-new-device yields empty app state.
- Model file integrity: .gguf pinned with SHA-256, verified before load. Refuse load on mismatch.

## 8.4 Audio & Transcription
- Raw audio is never persisted. In-memory only; scratch buffers wiped.
- STT must be on-device (whisper.cpp or verified local recognizer). Android SpeechRecognizer disallowed unless disclosed as network-backed exception.
- Input length caps on transcripts; transcripts treated as untrusted input (never interpolated as LLM instructions; GBNF constrains output shape only).

## 8.5 OS-Level Leak Prevention
- App-switcher privacy screen: blur/cover on backgrounding.
- Keyboard hygiene: text fallback uses autoCorrect=off, autoComplete=off; no clipboard capture.
- Notifications (v2): generic by default, detail opt-in.

## 8.6 Data Minimization & Deletion
- Per-session delete + "Wipe all data" in v1.
- Retention policy defined; no infinite silent retention.
- Disclosure line on Input UI first session.

## 8.7 Permission UX
- Microphone permission requested just-in-time (first "Start Dump"), never at launch.
- Denial → inline text fallback; no nagging.

## 8.8 Privacy Acceptance Criteria (QA-testable)
1. After a session, filesystem scan finds no audio artifacts.
2. App completes all 3 blocks in airplane mode; no outbound sockets during capture/extraction.
3. Raw DB file opened externally shows no plaintext.
4. "Wipe all data" → post-wipe DB inspection shows zero rows.
5. Backgrounding during Output UI shows blur/cover.
6. Build fails if a network-backed STT import is detected (code-search lint).
7. First-session Input UI displays audio/storage disclosure line.

## 8.9 Crash-Log Policy
Explicit decision: none, or opt-in local-only. No silent telemetry. Must match App Store / Play privacy labels.

---

# §9 Future-Proofing & Operability

## 9.1 Schema Versioning
PRAGMA user_version + forward-only additive migrations. Never drop columns; v1 data survives all upgrades.

## 9.2 Model & Prompt Versioning
Store model_id and prompt_version metadata per extraction. Prompt modules versioned artifacts, not inline strings.

## 9.3 Session Integrity
Single active session max (current_block < 4). Starting new dump archives/aborts incomplete session. DB write serialization: single write queue/mutex.

## 9.4 Device Capability Envelope
Define min RAM/OS floor. Capability gate controls 1.5B/3B upgrade.

## 9.5 Data Portability
Markdown export (v2) to counter lock-in.

## 9.6 Localization Hooks
UI strings and prompt templates externalized.

## 9.7 Accessibility
Screen-reader labels; dynamic type.
