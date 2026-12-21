// SEACARE live member counter
// --------------------------------------------------------------
// Use on ANY page of the website:
//
//   <span class="seacare-member-count">0</span> members
//   <script type="module" src="member-counter.js"></script>
//
// Every element with class "seacare-member-count" shows the live total
// and updates by itself when someone registers (no page refresh).

import { firebaseConfig, SDK } from "./firebase-config.js";
const { initializeApp, getApps } = await import(`${SDK}/firebase-app.js`);
const { getFirestore, doc, onSnapshot } = await import(`${SDK}/firebase-firestore.js`);

const app = getApps()[0] || initializeApp(firebaseConfig);
const db = getFirestore(app);

function animateTo(el, target) {
  const start = parseInt((el.textContent || "0").replace(/\D/g, ""), 10) || 0;
  if (start === target) { el.textContent = target.toLocaleString(); return; }
  const t0 = performance.now(), dur = 900;
  const step = (t) => {
    const p = Math.min(1, (t - t0) / dur);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = Math.round(start + (target - start) * eased).toLocaleString();
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

onSnapshot(
  doc(db, "stats", "members"),
  (snap) => {
    const count = snap.exists() ? (snap.data().count || 0) : 0;
    document.querySelectorAll(".seacare-member-count").forEach((el) => animateTo(el, count));
  },
  (err) => console.warn("SEACARE counter unavailable:", err.message)
);
