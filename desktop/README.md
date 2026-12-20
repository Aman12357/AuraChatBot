# Aura Meeting Assistant

A compact Electron companion for the local AuraChatBot backend.

## Run on Windows

1. In the repository root, configure `.env` with `AI_PROVIDER=gemini` and your own `GEMINI_API_KEY`. Never commit this file.
2. Start the AuraChatBot backend with `npm start`.
3. In another terminal, run `cd desktop`, `npm install`, then `npm start`.

The desktop companion connects only to `127.0.0.1:8765`. It does not show an account login or save local meeting questions to account history.

## Voice listening

- Press **Start listening** to explicitly request Windows system-audio loopback capture.
- Electron's display-media API currently requires a video track when requesting desktop loopback audio. Aura immediately stops that video track and processes only the audio track.
- Audio is streamed to the local backend, then to Gemini Live transcription (`gemini-transcribe-live-1`). Final transcript segments that match question patterns are sent to the existing Gemini Flash-Lite meeting-answer stream.
- Press **Stop listening** or close Aura to stop capture and close the transcription session.
- The listening status remains visible in the Aura window. Use this only where meeting participants have been appropriately informed and consented.

## Screen capture

Aura requests Electron window content protection as a best-effort capture-exclusion feature. Windows capture APIs and meeting applications may ignore it; Aura cannot guarantee invisibility during full-desktop sharing or recording. Check what is being shared before presenting.

## Privacy and network boundaries

- Audio capture starts only after the user presses Start listening.
- The local audio WebSocket endpoint accepts loopback connections only.
- Audio is streamed to Google's Gemini Live transcription service for speech recognition; it is not stored by this local companion.
- The local answer endpoint does not write meeting questions to account history.
- The system-audio loopback path is Windows-specific. If Windows does not expose an audio track, Aura shows an error and does not silently switch to microphone capture.
- Do not expose port 8765 to an untrusted network.
