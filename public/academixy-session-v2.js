const params = new URLSearchParams(location.search);
const reason = params.get("reason");
if (location.hash) history.replaceState(null, "", location.pathname + location.search);
const message = document.getElementById("auth-retry-message");
if (params.get("signed_out") === "1") {
  document.getElementById("auth-session-heading").textContent = "You’re signed out";
  document.getElementById("auth-session-action").textContent = "Sign in with IEOSUIA";
  message.textContent = "Sign in with IEOSUIA when you’re ready to return.";
} else if (reason === "flow_expired") {
  message.textContent = "This sign-in attempt expired or was started in a different browser. Start a fresh sign-in on this device.";
} else if (reason === "storage_unavailable") {
  message.textContent = "Your browser couldn’t save the session. Allow site storage for Academixy and try again.";
} else if (reason?.startsWith("invitation_")) {
  message.textContent = "Reopen the school invitation and sign in with the email address it was sent to.";
}
