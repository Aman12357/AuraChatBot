# Aura Meeting Assistant (desktop preview)

This is a separate Electron desktop companion for the existing AuraChatBot backend. It does not change the current Next.js web app or server.

## Current MVP

- Floating, always-on-top Windows desktop window.
- Connects with the existing `POST /api/auth/login` endpoint.
- Sends meeting questions to the authenticated `POST /api/meeting/stream` endpoint and displays Gemini/Ollama output as it arrives.
- Optional Electron content-protection request for supported screen-capture paths.
- Visible status and manual-input-only behavior. No microphone or meeting audio is captured in this MVP.

## Run on Windows 10/11

1. Install Node.js 20 or newer.
2. Open a terminal in this folder.
3. Run `npm install`.
4. Run `npm start`.
5. Enter your existing Aura backend URL (for example, `http://localhost:8765`) and sign in.

The backend must be reachable from this PC. Use HTTPS for a remotely hosted backend.

## Privacy and capture behavior

The capture-protection toggle asks Electron/Windows to exclude the overlay from supported capture methods. This is not guaranteed across Google Meet, Zoom, Teams, WhatsApp Desktop, browser sharing modes, GPU capture paths, or remote-desktop tools. Test the exact sharing mode before relying on it. The toggle is for protecting private notes, not for concealing activity or misrepresenting assistance to other participants.

Audio capture is intentionally not enabled yet. Before adding it, the app needs an explicit microphone/system-audio permission flow, a visible listening indicator, and clear controls to pause and stop capture. Follow meeting and workplace consent rules.

## Fast response mode

The desktop uses server-sent events (SSE). Gemini uses the SDK streaming API; Ollama uses its native streaming response. The meeting prompt favors concise, ready-to-say answers and limits output length. First-token latency depends on provider/network/model load; a 1–3 second start is a target, not a guarantee.

## Next implementation stage

Add opt-in audio capture and transcription with a persistent visible listening state, then validate behavior separately in Meet, Zoom, Teams, WhatsApp Desktop, and Chrome calls.
