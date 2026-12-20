"use strict";

const { WebSocketServer, WebSocket } = require("ws");

function attachMeetingAudio(server, { apiKey }) {
  const clients = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    const url = new URL(request.url, "http://127.0.0.1");
    if (url.pathname !== "/api/meeting/audio") return;

    const remote = String(request.socket.remoteAddress || "").replace(/^::ffff:/, "");
    if (remote !== "127.0.0.1" && remote !== "::1") {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
      return;
    }

    clients.handleUpgrade(request, socket, head, (client) => {
      clients.emit("connection", client, request);
    });
  });

  clients.on("connection", (client) => {
    if (!apiKey) {
      client.close(1011, "Gemini API key is not configured on the local backend.");
      return;
    }

    const endpoint = "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=" + encodeURIComponent(apiKey);
    const gemini = new WebSocket(endpoint);
    let ready = false;
    let closed = false;

    const closeBoth = (code = 1000, reason = "Session ended") => {
      if (closed) return;
      closed = true;
      if (gemini.readyState === WebSocket.OPEN || gemini.readyState === WebSocket.CONNECTING) gemini.close(code, reason);
      if (client.readyState === WebSocket.OPEN || client.readyState === WebSocket.CONNECTING) client.close(code, reason);
    };

    gemini.on("open", () => {
      gemini.send(JSON.stringify({
        setup: {
          model: "models/gemini-transcribe-live-1",
          generationConfig: { responseModalities: ["TEXT"] },
          inputAudioTranscription: {},
        },
      }));
    });

    gemini.on("message", (raw) => {
      let message;
      try { message = JSON.parse(raw.toString()); } catch { return; }

      if (message.setupComplete) {
        ready = true;
        if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({ type: "ready" }));
        return;
      }

      const content = message.serverContent;
      if (!content) return;

      const interim = content.interimInputTranscription?.text;
      if (interim && client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify({ type: "interim", text: interim }));
      }

      const finalText = content.inputTranscription?.text;
      if (finalText && client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify({ type: "transcript", text: finalText }));
      }
    });

    gemini.on("error", (error) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify({ type: "error", message: "Gemini live transcription connection failed: " + error.message }));
      }
      closeBoth(1011, "Gemini connection failed");
    });

    gemini.on("close", (code, reason) => {
      if (!closed && client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify({ type: "error", message: "Gemini transcription session ended (" + code + "). Stop and start listening again." }));
        client.close(1011, "Transcription session ended");
      }
      closed = true;
    });

    client.on("message", (raw) => {
      let packet;
      try { packet = JSON.parse(raw.toString()); } catch { return; }

      if (packet.type === "stop") {
        closeBoth(1000, "Listening stopped by user");
        return;
      }

      if (packet.type !== "audio" || typeof packet.data !== "string" || !ready) return;
      if (gemini.readyState !== WebSocket.OPEN) return;

      gemini.send(JSON.stringify({
        realtimeInput: {
          mediaChunks: [{
            mimeType: "audio/pcm;rate=16000",
            data: packet.data,
          }],
        },
      }));
    });

    client.on("close", () => closeBoth());
    client.on("error", () => closeBoth(1011, "Desktop connection failed"));
  });
}

module.exports = { attachMeetingAudio };
