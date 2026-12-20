const $ = (id) => document.getElementById(id);
let streamStarted = false;
let busy = false;
let audioStream = null;
let audioContext = null;
let audioSource = null;
let audioProcessor = null;
let audioSocket = null;
let listening = false;

function setBusy(value) {
  busy = value;
  $("askBtn").disabled = value;
  if (!listening) $("statusText").textContent = value ? "THINKING…" : "LOCAL • READY";
}

window.auraDesktop.onStream(({ type, data }) => {
  if (type === "token") {
    if (!streamStarted) { $("answer").textContent = ""; streamStarted = true; }
    $("answer").textContent += data.token || "";
  }
  if (type === "done") {
    $("answer").textContent = data.full_response || $("answer").textContent;
    setBusy(false);
  }
  if (type === "error") {
    $("answer").textContent += "\n\n" + (data.message || "Response failed.");
    setBusy(false);
  }
});

async function askAura(messageOverride) {
  const message = (messageOverride || $("question").value).trim();
  if (!message || busy) return;
  $("answer").textContent = "Aura is thinking…";
  streamStarted = false;
  setBusy(true);
  try {
    await window.auraDesktop.streamRequest({
      baseUrl: "http://127.0.0.1:8765",
      endpoint: "/api/meeting/local-stream",
      body: { message }
    });
    if (!messageOverride) $("question").value = "";
  } catch (error) {
    $("answer").textContent = "Cannot reach Aura backend. Start AuraChatBot on port 8765.\n\n" + (error.message || "");
    setBusy(false);
  }
}

function isLikelyQuestion(text) {
  const value = text.trim();
  return /\?\s*$/.test(value) ||
    /^(who|what|when|where|why|how|which|whose|whom|can you|could you|would you|do you|does anyone|can anyone|any thoughts|what do you think|please explain|tell us)\b/i.test(value);
}

function pcm16Base64(floatSamples, inputRate) {
  const ratio = inputRate / 16000;
  const outputLength = Math.floor(floatSamples.length / ratio);
  const pcm = new Int16Array(outputLength);
  for (let i = 0; i < outputLength; i++) {
    const sample = floatSamples[Math.min(floatSamples.length - 1, Math.floor(i * ratio))] || 0;
    const clamped = Math.max(-1, Math.min(1, sample));
    pcm[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(pcm.buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

async function startListening() {
  if (listening) return;
  $("listenBtn").disabled = true;
  $("statusText").textContent = "REQUESTING AUDIO…";
  try {
    audioStream = await navigator.mediaDevices.getDisplayMedia({
      audio: true,
      video: { frameRate: 1, width: 160, height: 90 }
    });
    // Chromium requires a video track for display-media capture. Aura only
    // processes the system-audio track and immediately stops the video track.
    audioStream.getVideoTracks().forEach((track) => track.stop());
    const audioTracks = audioStream.getAudioTracks();
    if (!audioTracks.length) throw new Error("Windows did not provide system audio. Check that audio is playing through your PC.");

    audioSocket = new WebSocket("ws://127.0.0.1:8765/api/meeting/audio");
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Gemini audio connection timed out.")), 12000);
      audioSocket.addEventListener("open", () => { clearTimeout(timeout); resolve(); }, { once: true });
      audioSocket.addEventListener("error", () => { clearTimeout(timeout); reject(new Error("Could not connect to the local Gemini transcription service.")); }, { once: true });
    });

    audioSocket.addEventListener("close", () => {
      if (listening) {
        $("answer").textContent = "Gemini transcription disconnected. Press Start listening to reconnect.";
        stopListening();
      }
    });

    audioSocket.addEventListener("message", (event) => {
      let packet;
      try { packet = JSON.parse(event.data); } catch { return; }
      if (packet.type === "ready") {
        $("statusText").textContent = "LISTENING • SYSTEM AUDIO";
      } else if (packet.type === "interim") {
        $("statusText").textContent = "HEARING…";
      } else if (packet.type === "transcript") {
        const transcript = String(packet.text || "").trim();
        if (transcript && isLikelyQuestion(transcript)) {
          $("answer").textContent = "Question detected: " + transcript + "\n\nPreparing an answer…";
          askAura(transcript);
        }
        $("statusText").textContent = "LISTENING • SYSTEM AUDIO";
      } else if (packet.type === "error") {
        $("answer").textContent = packet.message || "Audio transcription stopped.";
        stopListening();
      }
    });

    audioContext = new AudioContext({ sampleRate: 48000 });
    audioSource = audioContext.createMediaStreamSource(new MediaStream(audioTracks));
    audioProcessor = audioContext.createScriptProcessor(4096, 1, 1);
    audioProcessor.onaudioprocess = (event) => {
      if (!listening || !audioSocket || audioSocket.readyState !== WebSocket.OPEN) return;
      const samples = event.inputBuffer.getChannelData(0);
      audioSocket.send(JSON.stringify({ type: "audio", data: pcm16Base64(samples, audioContext.sampleRate) }));
    };
    audioSource.connect(audioProcessor);
    audioProcessor.connect(audioContext.destination);
    // Keep the output silent; the processor is used only as an audio tap.
    audioProcessor.onaudioprocess = ((original) => (event) => {
      event.outputBuffer.getChannelData(0).fill(0);
      original(event);
    })(audioProcessor.onaudioprocess);

    listening = true;
    $("listenBtn").hidden = true;
    $("stopBtn").hidden = false;
    $("statusText").textContent = "LISTENING • SYSTEM AUDIO";
  } catch (error) {
    $("answer").textContent = error.message || "Unable to start system-audio listening.";
    await stopListening();
    $("listenBtn").disabled = false;
  }
}

async function stopListening() {
  listening = false;
  if (audioProcessor) { audioProcessor.disconnect(); audioProcessor.onaudioprocess = null; audioProcessor = null; }
  if (audioSource) { audioSource.disconnect(); audioSource = null; }
  if (audioContext) { await audioContext.close().catch(() => {}); audioContext = null; }
  if (audioStream) { audioStream.getTracks().forEach((track) => track.stop()); audioStream = null; }
  if (audioSocket) {
    if (audioSocket.readyState === WebSocket.OPEN) audioSocket.send(JSON.stringify({ type: "stop" }));
    audioSocket.close();
    audioSocket = null;
  }
  $("listenBtn").hidden = false;
  $("listenBtn").disabled = false;
  $("stopBtn").hidden = true;
  $("statusText").textContent = "LOCAL • READY";
}

$("askBtn").addEventListener("click", () => askAura());
$("question").addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); askAura(); }
});
$("listenBtn").addEventListener("click", startListening);
$("stopBtn").addEventListener("click", stopListening);
$("minimize").addEventListener("click", () => window.auraDesktop.minimize());
$("close").addEventListener("click", () => { stopListening(); window.auraDesktop.close(); });
