const FIREBASE_CONFIG = {
  apiKey: "AIzaSyAMkO4RHx9ZAkmQbh-cI313UuKOD9hR4mw",
  authDomain: "lockedin-2dcee.firebaseapp.com",
  projectId: "lockedin-2dcee",
  storageBucket: "lockedin-2dcee.firebasestorage.app",
  messagingSenderId: "753839485435",
  appId: "1:753839485435:web:56a2b3b25ce7b7c2fbdb5e",
  measurementId: "G-MKFR2FENPW"
};

// ─────────────────────────────
// EMAILJS CONFIG
// Template variables required: to_email, to_name, otp, time
// ─────────────────────────────
const EMAILJS_CONFIG = {
  serviceId:  "service_h68fdim",
  templateId: "template_v40ormp",
  publicKey:  "wZKTQSBtnaUU0UYKh"
};

// ─────────────────────────────
// FIREBASE GLOBALS
// ─────────────────────────────
let app, auth, db;

// ─────────────────────────────
// INIT FIREBASE
// ─────────────────────────────
function initFirebase() {
  if (typeof firebase === "undefined") {
    console.error("Firebase SDK not loaded. Check your HTML script tags.");
    return false;
  }
  if (!firebase.apps.length) {
    app = firebase.initializeApp(FIREBASE_CONFIG);
  } else {
    app = firebase.app();
  }
  auth = firebase.auth();
  db   = firebase.firestore();
  console.log("Firebase initialized successfully");
  return true;
}

// ─────────────────────────────
// INIT EMAILJS  (call once on page load)
// Uses the official @emailjs/browser SDK loaded via CDN
// ─────────────────────────────
let _emailJSReady = false;
function initEmailJS() {
  if (_emailJSReady) return true;
  if (typeof emailjs === "undefined") {
    console.warn("EmailJS SDK not loaded.");
    return false;
  }
  try {
    // @emailjs/browser v4 syntax
    emailjs.init({ publicKey: EMAILJS_CONFIG.publicKey });
  } catch (_) {
    try {
      // emailjs-com v3 syntax fallback
      emailjs.init(EMAILJS_CONFIG.publicKey);
    } catch (err) {
      console.error("EmailJS init failed:", err);
      return false;
    }
  }
  _emailJSReady = true;
  console.log("EmailJS initialized successfully");
  return true;
}

// ─────────────────────────────
// OTP GENERATOR
// ─────────────────────────────
function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// ─────────────────────────────
// EMAIL OTP SENDER
// Requires EmailJS to be initialized first via initEmailJS()
// Template variables: to_email, to_name, otp, time
// ─────────────────────────────
async function sendOTPEmail(email, otp, username = "") {
  if (typeof emailjs === "undefined") {
    console.warn("EmailJS not loaded — DEMO MODE");
    alert(`[DEMO MODE] Your OTP is: ${otp}`);
    return true;
  }

  if (window.location.protocol === "file:") {
    console.warn("Running on file:// can break third-party API calls. Use a local web server (http://localhost).");
  }

  if (!initEmailJS()) {
    alert("[EMAIL ERROR] EmailJS failed to initialize. Please refresh and try again.");
    return false;
  }

  try {
    const result = await emailjs.send(
      EMAILJS_CONFIG.serviceId,
      EMAILJS_CONFIG.templateId,
      {
        to_email: email,
        to_name:  username || email,
        otp:      otp,
        time:     new Date().toLocaleString()
      },
      EMAILJS_CONFIG.publicKey
    );
    console.log("OTP email sent. Status:", result.status, result.text);
    return true;
  } catch (err) {
    console.error("EmailJS send error:", err);
    // Surface the real error details so it's easy to debug
    const detail = err?.text || err?.message || JSON.stringify(err);
    alert(`[EMAIL ERROR] Could not send OTP.\n\nReason: ${detail}\n\nCheck your EmailJS service/template IDs and that the sender email is verified.`);
    return false;
  }
}

// ─────────────────────────────
// AUDIT LOG  (users/{uid}/auditLog subcollection)
// ─────────────────────────────
async function logAuditEvent(uid, event, detail = "") {
  if (!db || !uid) return;
  try {
    await db.collection("users")
      .doc(uid)
      .collection("auditLog")
      .add({
        event,
        detail,
        timestamp: firebase.firestore.FieldValue.serverTimestamp(),
        userAgent: navigator.userAgent
      });
  } catch (err) {
    console.warn("Audit log failed:", err);
  }
}

// ─────────────────────────────
// SESSION TRACKING
// ─────────────────────────────
async function recordSession(uid) {
  if (!db || !uid) return;
  const sessionId = "sess_" + Date.now();
  sessionStorage.setItem("nb_session_id", sessionId);
  const ua = navigator.userAgent;
  let device = "Desktop";
  if (/mobile/i.test(ua)) device = "Mobile";
  else if (/tablet|ipad/i.test(ua)) device = "Tablet";
  let browser = "Unknown";
  if (/chrome/i.test(ua) && !/edge/i.test(ua)) browser = "Chrome";
  else if (/firefox/i.test(ua)) browser = "Firefox";
  else if (/safari/i.test(ua)) browser = "Safari";
  else if (/edge/i.test(ua)) browser = "Edge";
  try {
    await db.collection("users").doc(uid).collection("sessions").doc(sessionId).set({
      sessionId, device, browser, userAgent: ua,
      loginTime: firebase.firestore.FieldValue.serverTimestamp(),
      active: true
    });
    return sessionId;
  } catch (err) {
    console.warn("Session error:", err);
  }
}

// ─────────────────────────────
// END SESSION
// ─────────────────────────────
async function endSession(uid) {
  if (!db || !uid) return;
  const sessionId = sessionStorage.getItem("nb_session_id");
  if (!sessionId) return;
  try {
    await db.collection("users").doc(uid).collection("sessions").doc(sessionId)
      .update({ active: false, logoutTime: firebase.firestore.FieldValue.serverTimestamp() });
  } catch (err) {
    console.warn("End session failed:", err);
  }
}

// ─────────────────────────────
// PASSWORD STRENGTH
// ─────────────────────────────
function checkPasswordStrength(password) {
  let score = 0;
  if (password.length >= 8)  score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  if (score <= 1) return { level: "weak",   label: "Weak" };
  if (score === 2) return { level: "fair",   label: "Fair" };
  if (score === 3) return { level: "good",   label: "Good" };
  return               { level: "strong", label: "Strong" };
}

// ─────────────────────────────
// CAPTCHA
// ─────────────────────────────
function generateCaptcha() {
  const a = Math.floor(Math.random() * 12) + 1;
  const b = Math.floor(Math.random() * 12) + 1;
  const ops = ["+", "-", "×"];
  const op  = ops[Math.floor(Math.random() * ops.length)];
  let answer;
  if (op === "+") answer = a + b;
  else if (op === "-") answer = Math.abs(a - b);
  else answer = a * b;
  const question = op === "-" ? `${Math.max(a,b)} - ${Math.min(a,b)}` : `${a} ${op} ${b}`;
  return { question, answer };
}

// ─────────────────────────────
// AUTH GUARDS
// ─────────────────────────────
function requireAuth(redirectTo = "login.html") {
  return new Promise((resolve) => {
    if (!auth) { window.location.href = redirectTo; return; }
    auth.onAuthStateChanged((user) => {
      if (!user) window.location.href = redirectTo;
      else resolve(user);
    });
  });
}

function requireGuest(redirectTo = "user-dashboard.html") {
  if (!auth) return;
  auth.onAuthStateChanged(async (user) => {
    if (user) {
      const doc  = await db.collection("users").doc(user.uid).get();
      const data = doc.data();
      window.location.href = data?.role === "admin" ? "admin-dashboard.html" : redirectTo;
    }
  });
}

// ─────────────────────────────
// DEVICE INFO
// ─────────────────────────────
function getDeviceInfo() {
  const ua = navigator.userAgent;
  let device = "🖥️ Desktop";
  if (/mobile/i.test(ua)) device = "📱 Mobile";
  else if (/tablet|ipad/i.test(ua)) device = "📱 Tablet";
  let browser = "Unknown";
  if (/chrome/i.test(ua) && !/edge/i.test(ua)) browser = "Chrome";
  else if (/firefox/i.test(ua)) browser = "Firefox";
  else if (/safari/i.test(ua)) browser = "Safari";
  else if (/edge/i.test(ua)) browser = "Edge";
  return `${device} · ${browser}`;
}

// ─────────────────────────────
// ALERT UI
// ─────────────────────────────
function showAlert(container, message, type = "error") {
  if (!container) return;
  const icons = { error: "⚠", success: "✔", warn: "⚡", info: "ℹ" };
  const el = document.createElement("div");
  el.className = `alert alert-${type}`;
  el.innerHTML = `<span>${icons[type] || "ℹ"}</span><span>${message}</span>`;
  container.innerHTML = "";
  container.appendChild(el);
}

// ─────────────────────────────
// FORMAT TIMESTAMP
// ─────────────────────────────
function formatTs(ts) {
  if (!ts) return "—";
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

// ─────────────────────────────
// AUTO-INIT on DOM ready
// ─────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  if (typeof firebase !== "undefined" && !firebase.apps.length) {
    initFirebase();
  }
});