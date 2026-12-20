const $ = (id) => document.getElementById(id);
let authToken = localStorage.getItem("aura_meeting_token") || "";

function apiBase() {
  return $("apiUrl").value.trim().replace(/\/+$/, "");
}
function setStatus(message, connected = false) {
  $("statusText").textContent = message;
  document.querySelector(".dot").style.background = connected ? "#55c99a" : "#e1a94b";
  $("askBtn").disabled = !connected;
}
function showMessage(target, message) {
  $(target).textContent = message;
}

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
    const response = await fetch(url + "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });
    const data = await response.json();
    if (!response.ok || !data.token) throw new Error(data.message || data.error || "Login failed.");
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
  try {
    const response = await fetch(apiBase() + "/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + authToken
      },
      body: JSON.stringify({ message })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || data.error || "Request failed.");
    $("answer").textContent = data.response || "Aura returned an empty response.";
    $("question").value = "";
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
