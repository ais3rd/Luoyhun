# Native Milestone Tasks (RN Project Init)

## Android
- [ ] android:allowBackup="false" in AndroidManifest.xml
- [ ] android:dataExtractionRules / android:fullBackupContent excluding DB path
- [ ] SQLCipher-enabled op-sqlite build wired to DatabaseFactory
- [ ] Android Keystore integration for crypto.ts secure store

## iOS
- [ ] isExcludedFromBackup = true on DB file/directory URL after creation
- [ ] iOS Keychain integration for crypto.ts secure store
- [ ] App-switcher privacy screen (blur/cover on AppState background)

## STT
- [ ] whisper.cpp native module wired into speechService.ts
- [ ] Verify raw audio never written to disk (runtime scan against AC #9)
- [ ] Confirm no network STT imports (lint guard already enforces at test time)

## LLM
- [ ] Real .gguf load via llama.rn with runtime SHA-256 gate (modelIntegrity.ts)
- [ ] Compute and pin real hash for assets/models/Qwen1.5-0.5B-Chat-Q4_K_M.gguf

## Verification
- [ ] AC #1: raw DB file shows no plaintext
- [ ] AC #2: fresh-device backup restore yields empty state
- [ ] AC #7: corrupted .gguf load refused at runtime
- [ ] AC #9: post-session filesystem scan finds no audio artifacts
- [ ] AC #5: backgrounding Output UI shows blur/cover
