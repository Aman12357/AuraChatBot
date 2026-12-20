const $ = (id) => document.getElementById(id);
let authToken = localStorage.getItem("aura_meeting_token") || "";
let streamStarted = false;

function apiBase() { return $("apiUrl").value.trim().replace(/\/+$/, ""); }
function setStatus(message, connected = false) {
  $("statusText").textContent = message;
  document.querySelector(".dot").style.background = connected ? "#55c99a" : "#e1a94b";
  $("askBtn").disabled = !connected;
}
function showMessage(target, message) { $(target).textContent = message; }

window.auraDesktop.onStream(({ type, data }) => {
  if (type === "token") {
    if (!streamStarted) { $("answer").textContent = ""; streamStarted = true; }
    $("answer").textContent += data.token || "";
  }
  if (type === "done") {
    $("answer").textContent = data.full_response || $("answer").textContent;
    $("question").value = "";
  }
  if (type === "error") $("answer").textContent += "\n\n" + (data.message || "Streaming failed.");
});

$("minimize").addEventListener("click", () => window.auraDesktop.minimize());
$("close").addEventListener("click", () => window.auraDesktop.close());

$("privacyMode").addEventListener("change", async (event) => {
  const result = await window.auraDesktop.setCaptureProtection(event.target.checked);
  showMessage("connectMessage", result.enabled
    ? "Capture exclusion requested. Verify it in your meeting app."
    : "Capture exclusion is off.");
});

$("connectBtn").addEventListener("click", async () => {
  const url = apiBase();
  const email = $("email").value.trim();
  const password = $("password").value;
  if (!url || !email || !password) return showMessage("connectMessage", "Enter backend URL, email and password.");

  $("connectBtn").disabled = true;
  showMessage("connectMessage", "Connecting…");
  try {
    const result = await window.auraDesktop.apiRequest({
      baseUrl: url, endpoint: "/api/auth/login", method: "POST",
      body: { email, password }
    });
    const data = result.data || {};
    if (!result.ok || !data.token) throw new Error(data.message || data.error || "Login failed.");
    authToken = data.token;
    localStorage.setItem("aura_meeting_token", authToken);
    $("password").value = "";
    setStatus("Connected to Aura", true);
    showMessage("connectMessage", "Connected. Your session token is stored on this device.");
  } catch (error) {
    authToken = "";
    localStorage.removeItem("aura_meeting_token");
    setStatus("Not connected");
    showMessage("connectMessage", error.message || "Could not connect.");
  } finally {
    $("connectBtn").disabled = false;
  }
});

$("askBtn").addEventListener("click", async () => {
  const message = $("question").value.trim();
  if (!message || !authToken) return;
  $("askBtn").disabled = true;
  $("answer").textContent = "Aura is thinking…";
  streamStarted = false;
  try {
    await window.auraDesktop.streamRequest({
      baseUrl: apiBase(), endpoint: "/api/meeting/stream",
      token: authToken, body: { message }
    });
  } catch (error) {
    $("answer").textContent = "Could not get a response: " + (error.message || "Unknown error");
    if (/unauthoriz|token|expired/i.test(error.message || "")) {
      authToken = "";
      localStorage.removeItem("aura_meeting_token");
      setStatus("Session expired");
    }
  } finally {
    $("askBtn").disabled = !authToken;
  }
});

if (authToken) {
  setStatus("Saved session found", true);
  showMessage("connectMessage", "A saved login token is available. Reconnect if it has expired.");
} else {
  setStatus("Not connected");
}
