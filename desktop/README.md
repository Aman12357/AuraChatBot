# Aura Meeting Assistant (desktop preview)

A compact Electron companion for the existing AuraChatBot backend.

## Run on Windows

1. Start the AuraChatBot backend from the repository root with `npm start`.
2. In another terminal, run `cd desktop`, `npm install`, then `npm start`.
3. The desktop overlay connects directly to `127.0.0.1:8765`; no email, password, backend URL field, or account login is shown.

## Window behavior

- Minimal floating response window with a question field and streaming answer.
- Enter sends a question; Shift+Enter adds a new line.
- The local companion endpoint is restricted to loopback requests and does not use account history or save meeting questions to an account.
- The endpoint is intentionally unauthenticated for local desktop use. Other software running on the same PC can also make local requests; do not expose the backend port to an untrusted network.

## Privacy

This MVP does not capture microphone, system audio, meeting audio, or screen content. Questions must be entered manually. The overlay's visibility and screen-sharing behavior are not a guarantee of capture exclusion.
