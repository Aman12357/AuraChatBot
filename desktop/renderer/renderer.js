const $ = (id) => document.getElementById(id);
let streamStarted = false;
let busy = false;

function setBusy(value) {
  busy = value;
  $("askBtn").disabled = value;
  $("statusText").textContent = value ? "THINKING…" : "LOCAL • READY";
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

async function askAura() {
  const message = $("question").value.trim();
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
    $("question").value = "";
  } catch (error) {
    $("answer").textContent = "Cannot reach Aura backend. Start the AuraChatBot server on port 8765.\n\n" + (error.message || "");
    setBusy(false);
  }
}

$("askBtn").addEventListener("click", askAura);
$("question").addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); askAura(); }
});
$("minimize").addEventListener("click", () => window.auraDesktop.minimize());
$("close").addEventListener("click", () => window.auraDesktop.close());
