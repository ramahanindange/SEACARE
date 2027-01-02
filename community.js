// SEACARE members' chat. The page is community.html, and the security rules are in Firebase > Firestore > Rules.
const $ = id => document.getElementById(id);
const VIEWS = ["loading", "gate", "verify", "denied", "failed", "chat"];
const show = v => { document.querySelectorAll("dialog[open]").forEach(d => d.close()); VIEWS.forEach(x => $(x).classList.toggle("hidden", x !== v)); document.body.classList.toggle("in", v === "chat"); };

// ---------- Things you can edit ----------
// Room ids must match the list in the database rules. Names and descriptions can be changed freely.
const ROOMS = [
  { id: "general", name: "General", about: "Introduce yourself and talk about life on the coast.", emptyTitle: "Say hello", emptyText: "Tell members your name, where you live and what you do on the coast." },
  { id: "ideas", name: "Ideas and projects", about: "Suggest activities and projects SEACARE could take on.", emptyTitle: "Share the first idea", emptyText: "What should SEACARE do next, where, and who would it help?" },
  { id: "fieldwork", name: "Events and fieldwork", about: "Plan clean-ups, surveys, restoration days and meetings.", emptyTitle: "Plan something together", emptyText: "Suggest an activity with a place and a date, and see who can join." },
  { id: "questions", name: "Questions and help", about: "Ask about membership, tasks or marine science.", emptyTitle: "Ask a question", emptyText: "Other members and the SEACARE team can answer here." },
  { id: "announcements", name: "Announcements", about: "News from the SEACARE team.", emptyTitle: "No announcements yet", emptyText: "News from the SEACARE team will appear here.", staffOnly: true }
];
const RULES = [
  "Be respectful. Insults, harassment and discrimination are not allowed.",
  "Some members are secondary school students. Keep everything suitable for them, and do not ask them to move to a private chat.",
  "Do not post phone numbers, home addresses or other private details, yours or anyone else's.",
  "Keep to SEACARE's work and the coast. No advertising, party politics or unverified news.",
  "Use Report on any message that worries you. The SEACARE team can remove messages and stop a member from posting."
];
const ADMINS = ["info@seacare.or.tz", "kamiratiathumani@seacare.or.tz"];   // also set in the database rules
const PAGE = 40;
// -----------------------------------------

document.querySelectorAll("[data-rules]").forEach(u => RULES.forEach(r => { const li = document.createElement("li"); li.textContent = r; u.appendChild(li); }));

$("retry").onclick = () => location.reload();
let A, F, auth, db;
try {
  const { SDK, getSeacareApp } = await import("./firebase-config.js?v=13");
  const app = await getSeacareApp();
  [A, F] = await Promise.all([import(`${SDK}/firebase-auth.js`), import(`${SDK}/firebase-firestore.js`)]);
  auth = A.getAuth(app); db = F.getFirestore(app);
} catch (e) { console.warn(e); show("failed"); throw e; }

// A question in SEACARE's own style instead of the browser's grey pop-up
function ask({ title, text = "", ok, red = false, input = false, cancel = true }) {
  $("askT").textContent = title; $("askP").textContent = text; $("askI").value = ""; $("askI").classList.toggle("hidden", !input);
  $("askOk").textContent = ok; $("askOk").className = "btn" + (red ? " red" : ""); $("askNo").classList.toggle("hidden", !cancel);
  const d = $("askDlg"); d.returnValue = ""; d.showModal(); (input ? $("askI") : red ? $("askNo") : $("askOk")).focus();
  return new Promise(r => d.addEventListener("close", () => r(d.returnValue === "ok" ? (input ? $("askI").value.trim() : true) : null), { once: true }));
}
$("rulesBtn").onclick = () => $("rulesDlg").showModal();
$("modBtn").onclick = () => $("modDlg").showModal(); $("modX").onclick = () => $("modDlg").close();
const say = (id, t, cls = "") => { $(id).className = "msg " + cls; $(id).textContent = t; };
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };

// ---------- Log in ----------
let isNew = false;
function mode(n) {
  isNew = n; $("tabIn").setAttribute("aria-selected", !n); $("tabNew").setAttribute("aria-selected", n);
  $("gNewBox").classList.toggle("hidden", !n); $("gForgot").classList.toggle("hidden", n);
  $("gBtn").textContent = n ? "Create account" : "Log in"; $("gPass").autocomplete = n ? "new-password" : "current-password"; say("gMsg", "");
}
$("tabIn").onclick = () => mode(false); $("tabNew").onclick = () => mode(true);

// Must match Firebase > Authentication > Settings > Password policy
const NEED = "Choose a password with at least 10 characters, including a capital letter, a small letter and a number.";
const OKS = { len: p => p.length >= 10, up: p => /[A-Z]/.test(p), low: p => /[a-z]/.test(p), num: p => /\d/.test(p) };
$("gPass").oninput = () => document.querySelectorAll("[data-n]").forEach(l => l.classList.toggle("ok", OKS[l.dataset.n]($("gPass").value)));
$("gShow").onclick = () => { const on = $("gPass").type === "password"; $("gPass").type = $("gPass2").type = on ? "text" : "password"; $("gShow").textContent = on ? "Hide" : "Show"; $("gShow").setAttribute("aria-pressed", on); };
const ERR = {
  "auth/email-already-in-use": "This email already has an account. Choose Log in, or use \"I forgot my password\" there.",
  "auth/invalid-email": "That email address does not look right.",
  "auth/weak-password": NEED,
  "auth/password-does-not-meet-requirements": NEED,
  "auth/too-many-requests": "Too many attempts. Wait a few minutes and try again.",
  "auth/network-request-failed": "No connection. Check your internet and try again.",
  "auth/operation-not-allowed": "New accounts are not open yet. Please write to info@seacare.or.tz.",
  "auth/admin-restricted-operation": "New accounts are not open yet. Please write to info@seacare.or.tz."
};
async function sendVerify(u) {
  try { await A.sendEmailVerification(u, { url: "https://seacare.or.tz/community" }); }
  catch (e) { if (/continue-ur/.test(e.code || "")) await A.sendEmailVerification(u); else throw e; }
}
$("gForm").onsubmit = async e => {
  e.preventDefault();
  const em = $("gEmail").value.trim().toLowerCase(), pw = $("gPass").value;
  if (!em || !pw) return say("gMsg", "Fill in your email and password.", "err");
  if (isNew && !Object.values(OKS).every(f => f(pw))) return say("gMsg", NEED, "err");
  if (isNew && pw !== $("gPass2").value) return say("gMsg", "The two passwords are not the same. Type them again.", "err");
  $("gBtn").disabled = true; say("gMsg", isNew ? "Creating your account..." : "Logging in...");
  try {
    if (isNew) { const c = await A.createUserWithEmailAndPassword(auth, em, pw); await sendVerify(c.user).catch(() => say("vMsg", "The email could not be sent. Press Send it again.", "err")); }
    else await A.signInWithEmailAndPassword(auth, em, pw);
    $("gPass").value = $("gPass2").value = ""; $("gPass").oninput(); mode(false);
  } catch (x) { say("gMsg", ERR[x.code] || (isNew ? "The account could not be created. Please try again." : "Wrong email or password. If this is your first visit, choose Create account."), "err"); }
  $("gBtn").disabled = false;
};
$("gForgot").onclick = async () => {
  const em = $("gEmail").value.trim().toLowerCase();
  if (!em) return say("gMsg", "Type your email above first.", "err");
  try { await A.sendPasswordResetEmail(auth, em); } catch (x) { if (/network|too-many|invalid-email/.test(x.code || "")) return say("gMsg", ERR[x.code], "err"); }
  say("gMsg", "If that email has an account, a link to set a new password is on its way.", "ok");
};
document.querySelectorAll("[data-out]").forEach(b => b.onclick = () => A.signOut(auth));
$("vAgain").onclick = async () => { try { await sendVerify(auth.currentUser); say("vMsg", "Sent. It can take a few minutes to arrive.", "ok"); } catch (x) { say("vMsg", ERR[x.code] || "It could not be sent. Try again shortly.", "err"); } };
async function checkVerified(quiet) {
  const u = auth.currentUser; if (!u) return;
  try {
    await u.reload();
    if (auth.currentUser.emailVerified) { await auth.currentUser.getIdToken(true); return enter(auth.currentUser); }
    if (!quiet) say("vMsg", "Not confirmed yet. Open the link in the email first.", "err");
  } catch { if (!quiet) say("vMsg", ERR["auth/network-request-failed"], "err"); }
}
$("vDone").onclick = () => checkVerified(false);
document.addEventListener("visibilitychange", () => { if (!document.hidden && !$("verify").classList.contains("hidden")) checkVerified(true); });

// ---------- Who is this? ----------
let me = null, room = null, stops = [], roomStop = null;
function leave() { stops.forEach(f => f()); stops = []; roomStop?.(); roomStop = null; me = null; room = null; $("list").replaceChildren(); $("cText").value = ""; setReply(null); document.title = TITLE; }
const TITLE = document.title;
A.onAuthStateChanged(auth, u => { leave(); u ? enter(u) : show("gate"); });

async function enter(u) {
  const email = (u.email || "").toLowerCase(), admin = ADMINS.includes(email);
  if (!admin && !u.emailVerified) { $("vEmail").textContent = email; return show("verify"); }
  leave(); show("loading");
  try {
    const s = await F.getDoc(F.doc(db, "chatCards", email)).catch(x => { if (x.code === "permission-denied") return null; throw x; });
    if (auth.currentUser?.uid !== u.uid) return;
    const c = s?.exists() ? s.data() : null;
    if (!c && !admin) { $("dEmail").textContent = email; return show("denied"); }
    me = { uid: u.uid, admin, name: c?.name || "SEACARE Team", memberNo: c?.memberNo || "", role: c?.role || "", blocked: false };
  } catch (e) { console.warn(e); return show("failed"); }
  $("meName").textContent = me.name; $("whoami").textContent = [me.role, me.memberNo].filter(Boolean).join(", ") || auth.currentUser.email; $("meAv").replaceChildren(avatar(me.name, me.memberNo, me.admin));
  $("modBtn").classList.toggle("hidden", !admin);
  drawRooms(); show("chat");
  openRoom(ROOMS.find(r => r.id === location.hash.slice(1)) || ROOMS[0]);
  stops.push(F.onSnapshot(F.doc(db, "stats", "members"), s => { const n = s.exists() ? s.data().count : 0; $("total").textContent = n ? `${n} approved member${n === 1 ? "" : "s"}` : ""; }, () => {}));
  watchOthers(); admin ? watchMod() : watchBlock();
}
const lost = e => { console.warn(e); if (e.code === "permission-denied" && me && !me.admin) { $("dEmail").textContent = auth.currentUser?.email || ""; leave(); show("denied"); } else if (me) note("The connection to the chat was lost. Reload the page to continue."); };

// ---------- Rooms ----------
const msgs = id => F.collection(db, "chatRooms", id, "messages");
const seenKey = id => `seacare-chat-${me.uid}-${id}`;
const unread = new Set();
function drawRooms() {
  const x = $("rooms").scrollLeft, f = document.activeElement?.dataset?.room; $("rooms").replaceChildren(...ROOMS.map(r => {
    const b = document.createElement("button"); b.type = "button"; b.dataset.room = r.id; const im = document.createElement("img"); im.src = `img/chat/${r.id}-s.jpg`; im.alt = ""; im.width = im.height = 42; b.append(im, r.name);
    b.setAttribute("aria-current", r === room); if (unread.has(r.id)) { const i = document.createElement("span"); i.className = "new"; i.textContent = "New"; b.appendChild(i); }
    b.onclick = () => openRoom(r); return b;
  }));
  $("rooms").scrollLeft = x; if (f) document.querySelector(`[data-room="${f}"]`)?.focus({ preventScroll: true });
  document.title = (unread.size ? "New messages | " : "") + TITLE;
}
// One small listener per room shows which rooms have something new
function watchOthers() {
  unread.clear();
  ROOMS.forEach(r => stops.push(F.onSnapshot(F.query(msgs(r.id), F.orderBy("createdAt", "desc"), F.limit(1)), s => {
    if (!me) return; const d = s.docs[0]?.data({ serverTimestamps: "estimate" }); if (!d) { unread.delete(r.id); return drawRooms(); }
    const t = d.createdAt.toMillis();
    if ((r === room && !document.hidden) || d.uid === me.uid) { store.set(seenKey(r.id), t); unread.delete(r.id); }
    else if (t > +(store.get(seenKey(r.id)) || 0)) unread.add(r.id); else unread.delete(r.id);
    drawRooms();
  }, lost)));
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && me && room) { store.set(seenKey(room.id), Date.now()); unread.delete(room.id); drawRooms(); } });

let size = PAGE, rows = [], seenAt = 0;
function openRoom(r) {
  if (r === room) return;
  room = r; size = PAGE; rows = []; setReply(null); note(""); history.replaceState(null, "", "#" + r.id);
  seenAt = +(store.get(seenKey(r.id)) || 0); store.set(seenKey(r.id), Date.now()); unread.delete(r.id); drawRooms();
  const tab = document.querySelector(`[data-room="${r.id}"]`), bar = $("rooms"); bar.scrollLeft = tab.offsetLeft - bar.offsetLeft - 40; $("jump").classList.add("hidden");
  $("phead").style.backgroundImage = `url(img/chat/${r.id}.jpg)`; $("cText").placeholder = r.staffOnly ? "Write an announcement" : `Write to ${r.name}`;
  $("rName").textContent = r.name; $("rAbout").textContent = r.about; composer(); listen(true);
}
function composer() {
  const why = me.blocked ? "You cannot post at the moment. Write to info@seacare.or.tz if you have questions." : room.staffOnly && !me.admin ? "Only the SEACARE team posts here. You can like announcements and talk about them in General." : "";
  $("cForm").classList.toggle("hidden", !!why); $("cFoot").classList.toggle("hidden", !!why); $("cNote").classList.toggle("hidden", !why); $("cNote").textContent = why;
}
function listen(first) {
  roomStop?.(); let fresh = first; const r = room;
  if (first) empty("Loading messages...");
  roomStop = F.onSnapshot(F.query(msgs(r.id), F.orderBy("createdAt", "desc"), F.limit(size)), s => {
    if (r !== room) return;
    const L = $("list"), near = L.scrollHeight - L.scrollTop - L.clientHeight < 120, fromEnd = L.scrollHeight - L.scrollTop, n = rows.length, last = rows.at(-1)?.id;
    rows = s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) })).reverse();
    draw();
    const mineNew = rows.at(-1)?.id !== last && rows.at(-1)?.uid === me.uid;
    if (fresh || near || mineNew) { L.scrollTop = L.scrollHeight; $("jump").classList.add("hidden"); } else if (rows.at(-1)?.id !== last && rows.length >= n) $("jump").classList.remove("hidden"); else if (rows.length > n && rows.at(-1)?.id === last) L.scrollTop = L.scrollHeight - fromEnd;
    fresh = false;
  }, lost);
}
const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const COLOURS = ["#0672b8", "#0e7c78", "#1a7431", "#b0440a", "#5b4494", "#a3315f", "#3d5a80"];
function avatar(name, key, staff) {
  const a = mk("div", "av"); a.setAttribute("aria-hidden", "true");
  if (staff) { const i = document.createElement("img"); i.src = "img/icon-192.png"; i.alt = ""; a.append(i); return a; }
  const w = name.trim().split(/\s+/); a.textContent = ((w[0]?.[0] || "") + (w.length > 1 ? w.at(-1)[0] : "")).toUpperCase();
  a.style.background = COLOURS[[...(key || name)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % COLOURS.length]; return a;
}
const empty = t => $("list").replaceChildren(mk("p", "empty", t));
function linkify(el, text) {
  let i = 0; for (const m of text.matchAll(/https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]']/g)) {
    el.append(text.slice(i, m.index)); const a = mk("a", "", m[0]); a.href = m[0]; a.target = "_blank"; a.rel = "noopener nofollow ugc"; el.append(a); i = m.index + m[0].length;
  } el.append(text.slice(i));
}
const dayName = d => { const t = new Date(), y = new Date(); y.setDate(y.getDate() - 1); return d.toDateString() === t.toDateString() ? "Today" : d.toDateString() === y.toDateString() ? "Yesterday" : d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }); };
function draw() {
  if (!rows.length) { const e = mk("div", "empty"); e.append(mk("b", "", room.emptyTitle), room.emptyText); return $("list").replaceChildren(e); }
  const out = []; let day = "", prev = null, marked = false;
  if (rows.length >= size) { const b = mk("button", "lnk older", "Show older messages"); b.onclick = () => { size += PAGE; listen(false); }; out.push(b); }
  for (const m of rows) {
    const d = m.createdAt.toDate(), dn = dayName(d); if (dn !== day) { out.push(mk("div", "day", dn)); day = dn; prev = null; }
    if (!marked && seenAt && m.uid !== me.uid && +d > seenAt) { out.push(mk("div", "day fresh", "New since your last visit")); marked = true; prev = null; }
    // Messages sent close together by the same person are shown as one block
    const cont = prev && prev.uid === m.uid && prev.staff === m.staff && !m.reply && d - prev.createdAt.toDate() < 300000; prev = m;
    const el = mk("article", "m" + (cont ? " cont" : "")), body = mk("div"); el.dataset.id = m.id; el.append(cont ? mk("div") : avatar(m.name, m.memberNo, m.staff), body);
    const clock = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    if (cont) el.title = clock; else {
      const h = mk("div", "mh"); h.append(mk("b", "", m.name)); if (m.staff) h.append(mk("span", "tag", "SEACARE team"));
      const sub = [m.role, m.memberNo].filter(Boolean).join(", "); if (sub) h.append(mk("span", "", sub)); h.append(mk("time", "", clock)); body.append(h);
    }
    if (m.reply) { const o = rows.find(x => x.id === m.reply.id), q = mk("button", "q"); q.type = "button"; q.append(mk("b", "", m.reply.name), o ? (o.text.length > 160 ? o.text.slice(0, 160) + "..." : o.text) : "Earlier message"); q.onclick = () => goTo(m.reply.id); body.append(q); }
    const t = mk("p", "mt"); linkify(t, m.text); body.append(t);
    const a = mk("div", "ma"), likes = m.likes || [], on = likes.includes(me.uid);
    if (likes.length) { const k = mk("button", "lk" + (on ? " on" : "")); k.type = "button"; k.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5S3 15 3 8.8A4.8 4.8 0 0 1 12 6.4 4.8 4.8 0 0 1 21 8.8C21 15 12 20.5 12 20.5z"/></svg>'; k.append(likes.length); k.setAttribute("aria-label", `${likes.length} like${likes.length === 1 ? "" : "s"}`); k.onclick = () => like(m, on); body.append(k); }
    const act = (label, fn, cls) => { const b = mk("button", cls, label); b.type = "button"; b.onclick = fn; a.append(b); return b; };
    act(on ? "Liked" : "Like", () => like(m, on), on ? "on" : "").setAttribute("aria-pressed", on);
    if (!me.blocked && (!room.staffOnly || me.admin)) act("Reply", () => { setReply(m); $("cText").focus(); });
    if (m.uid !== me.uid && !me.admin) act("Report", () => report(m));
    if (m.uid === me.uid || me.admin) act("Delete", () => del(m));
    if (me.admin && m.uid !== me.uid && !m.staff) act("Block", () => block(m.uid, m.name));
    body.append(a); out.push(el);
  }
  $("list").replaceChildren(...out);
}

function goTo(id) { const e = [...$("list").children].find(x => x.dataset.id === id); if (!e) return; e.scrollIntoView({ block: "center" }); e.classList.add("flash"); setTimeout(() => e.classList.remove("flash"), 1600); }
$("jump").onclick = () => { $("list").scrollTop = $("list").scrollHeight; };
$("list").onscroll = () => { const L = $("list"); if (L.scrollHeight - L.scrollTop - L.clientHeight < 60) $("jump").classList.add("hidden"); };

// ---------- Writing ----------
let replyTo = null;
const note = t => ["cMsg", "mMsg"].forEach(i => { $(i).textContent = t; $(i).classList.toggle("hidden", !t); });
function setReply(m) { replyTo = m; $("replyBar").classList.toggle("hidden", !m); $("replyTxt").textContent = m ? `Replying to ${m.name}: ${m.text}` : ""; }
$("replyX").onclick = () => setReply(null);
const grow = () => { const t = $("cText"); t.style.height = "54px"; t.style.height = Math.min(160, t.scrollHeight + 2) + "px"; const left = 2000 - t.value.length; $("cLeft").textContent = left < 200 ? `${left} characters left` : ""; $("cFoot").classList.toggle("near", left < 200); };
$("cText").oninput = grow;
// Computer: Enter sends, Shift+Enter makes a new line. Phone: Enter makes a new line, use the Send button.
$("cText").onkeydown = e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing && matchMedia("(hover:hover) and (pointer:fine)").matches) { e.preventDefault(); $("cForm").requestSubmit(); } };
$("cForm").onsubmit = async e => {
  e.preventDefault(); const text = $("cText").value.trim(); if (!text || $("cBtn").disabled) return;
  if (!navigator.onLine) return note("You are offline. Your message is still here, send it when you are connected.");
  const d = { uid: me.uid, name: me.name, memberNo: me.memberNo, role: me.role, staff: me.admin, text, likes: [], createdAt: F.serverTimestamp() };
  if (replyTo) d.reply = { id: replyTo.id, name: replyTo.name };
  const was = replyTo; note(""); $("cBtn").disabled = true; $("cText").value = ""; setReply(null); grow();
  try {
    // The pace record lets the database refuse more than one message every 2 seconds from the same member
    const b = F.writeBatch(db), r = F.doc(msgs(room.id)); b.set(r, d);
    if (!me.admin) b.set(F.doc(db, "chatPace", me.uid), { at: F.serverTimestamp(), mid: r.id });
    await b.commit();
  }
  catch (x) { if (!$("cText").value) $("cText").value = text; setReply(was); grow(); note(x.code === "permission-denied" ? "This message was not accepted. Wait a few seconds and send it again. If it keeps happening, write to info@seacare.or.tz." : "Not sent. Check your connection and try again."); }
  $("cBtn").disabled = false;
};
const ref = m => F.doc(db, "chatRooms", room.id, "messages", m.id);
const tryIt = async (f, t) => { try { note(""); await f(); return true; } catch (x) { console.warn(x); note(t); return false; } };
const like = (m, on) => tryIt(() => F.updateDoc(ref(m), { likes: on ? F.arrayRemove(me.uid) : F.arrayUnion(me.uid) }), "Your like was not saved. Try again.");
const sure = () => ask({ title: "Delete this message?", text: "It will disappear for everyone. This cannot be undone.", ok: "Delete message", red: true });
const del = async m => await sure() && tryIt(() => F.deleteDoc(ref(m)), "The message could not be deleted. Try again.");
async function report(m) {
  const why = await ask({ title: "Report this message", text: "Tell the SEACARE team what is wrong. Only they will see your report.", ok: "Send report", input: true }); if (why === null) return;
  if (await tryIt(() => F.setDoc(F.doc(db, "chatReports", `${m.id}_${me.uid}`), { room: room.id, msgId: m.id, authorUid: m.uid, author: m.name, text: m.text, by: me.name, byUid: me.uid, reason: why.slice(0, 500), createdAt: F.serverTimestamp() }),
    "The report was not sent. You may already have reported this message.")) ask({ title: "Report sent", text: "Thank you. The SEACARE team will look at it.", ok: "Close", cancel: false });
}

// ---------- SEACARE team tools ----------
const block = async (uid, name) => await ask({ title: `Block ${name}?`, text: "They can still read the chat but cannot post. You can undo this under Moderation.", ok: "Block member", red: true }) && tryIt(() => F.setDoc(F.doc(db, "chatBlocks", uid), { name, by: auth.currentUser.email, at: F.serverTimestamp() }), "The member could not be blocked. Try again.");
const watchBlock = () => stops.push(F.onSnapshot(F.doc(db, "chatBlocks", me.uid), s => { if (me) { me.blocked = s.exists(); composer(); if (rows.length) draw(); } }, () => {}));
function watchMod() {
  stops.push(F.onSnapshot(F.query(F.collection(db, "chatReports"), F.orderBy("createdAt", "desc"), F.limit(50)), s => {
    $("repN").textContent = s.size; $("modBtn").textContent = "Moderation"; if (s.size) $("modBtn").append(mk("em", "", s.size));
    $("repList").replaceChildren(...(s.size ? s.docs.map(x => {
      const r = x.data(), el = mk("div", "rep"); el.append(mk("b", "", `${r.author} in ${ROOMS.find(q => q.id === r.room)?.name || r.room}`), mk("p", "", r.text), mk("p", "hint", `Reported by ${r.by}${r.reason ? ": " + r.reason : ""}`));
      const b = (t, f) => { const k = mk("button", "lnk", t); k.onclick = f; el.append(k); };
      b("Delete message", async () => await sure() && tryIt(async () => { await F.deleteDoc(F.doc(db, "chatRooms", r.room, "messages", r.msgId)); await F.deleteDoc(x.ref); }, "The message could not be deleted."));
      b("Block member", () => block(r.authorUid, r.author)); b("Dismiss report", () => tryIt(() => F.deleteDoc(x.ref), "The report could not be dismissed.")); return el;
    }) : [mk("p", "", "No reports waiting.")]));
  }, e => console.warn(e)));
  stops.push(F.onSnapshot(F.collection(db, "chatBlocks"), s => {
    $("blkN").textContent = s.size;
    $("blkList").replaceChildren(...(s.size ? s.docs.map(x => { const el = mk("div", "rep"), k = mk("button", "lnk", "Allow posting again"); el.append(mk("p", "", x.data().name), k); k.onclick = () => tryIt(() => F.deleteDoc(x.ref), "That did not work. Try again."); return el; }) : [mk("p", "", "Nobody is blocked.")]));
  }, e => console.warn(e)));
}
