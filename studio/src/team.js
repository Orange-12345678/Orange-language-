// Team coding: share a project with friends through a Firebase Realtime Database.
// Everyone in a room sees the same files (scripts, models, animations, pictures, sounds, the scene),
// each other's cursors and a team chat. Room data:
//   rooms/<CODE>/meta        { name, language, owner, createdAt }
//   rooms/<CODE>/members/<uid> { name, joinedAt, cursor: { path, line, column } }
//   rooms/<CODE>/files/<key> { path, kind: 'text'|'binary', text | chunkCount, sig, by, complete }
//   rooms/<CODE>/chat/<id>   { uid, name, text, at }
//   roomMembers/<CODE>/<uid> = true   (lets database rules check who is in a room)
const FIREBASE = 'https://www.gstatic.com/firebasejs/10.14.1/';
const CHUNK = 180 * 1024;
const MAX_FILE = 12 * 1024 * 1024;
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const COLORS = ['#ff9a55', '#8db3ff', '#6ee7a0', '#f9a8d4', '#f9c74f', '#c4a7ff', '#7dd3fc'];
export const colorOf = (uid) => { let h = 0; for (const c of String(uid)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLORS[h % COLORS.length]; };
const keyOf = (path) => encodeURIComponent(path).replace(/\./g, '%2E');
const sigOf = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16) + ':' + s.length; };
function b64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); }
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const formatCode = (c) => (c.length === 8 ? c.slice(0, 4) + ' ' + c.slice(4) : c);
export const cleanCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

function readConfig(raw) {
  raw = String(raw || '').trim();
  if (!raw) throw new Error('Team needs a Firebase server first: open Settings → Team and paste your Firebase settings.');
  const a = raw.indexOf('{'), b = raw.lastIndexOf('}');
  if (a >= 0 && b > a) raw = raw.slice(a, b + 1);
  let cfg;
  try { cfg = JSON.parse(raw.replace(/([{,]\s*)([A-Za-z_$][\w$]*)\s*:/g, '$1"$2":').replace(/'/g, '"').replace(/,\s*}/g, '}')); }
  catch (e) { throw new Error("Couldn't read the Firebase settings in Settings → Team. Paste the firebaseConfig { ... } object from the Firebase console."); }
  for (const k of ['apiKey', 'projectId', 'databaseURL', 'appId']) if (!cfg[k]) throw new Error(`The Firebase settings need ${k}. Turn on Realtime Database in Firebase, then copy the settings again.`);
  return cfg;
}
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not reach the team server. Check your internet.')); document.head.append(s); }); }

export class Team {
  // hooks: { settings(), onMembers(map), onChat(msg), onFile(path, data), onRemove(path), onState(text, kind) }
  constructor(hooks) {
    this.h = hooks;
    this.db = null; this.uid = ''; this.room = ''; this.ref = null; this.members = {};
    this.sent = new Map(); this.pending = new Map(); this.timer = 0; this.applying = false;
  }
  get on() { return !!this.ref; }
  async connect() {
    const s = this.h.settings();
    const cfg = readConfig(s.firebase);
    if (!window.firebase || !window.firebase.database) {
      await loadScript(FIREBASE + 'firebase-app-compat.js');
      await loadScript(FIREBASE + 'firebase-auth-compat.js');
      await loadScript(FIREBASE + 'firebase-database-compat.js');
    }
    if (!this.app) {
      try { this.app = window.firebase.app('orange-studio'); } catch (e) { this.app = window.firebase.initializeApp(cfg, 'orange-studio'); }
      this.auth = this.app.auth(); this.db = this.app.database();
    }
    this.uid = this.auth.currentUser ? this.auth.currentUser.uid : (await this.auth.signInAnonymously()).user.uid;
    this.TS = window.firebase.database.ServerValue.TIMESTAMP;
  }
  name() { return (this.h.settings().name || '').trim().slice(0, 24) || 'Coder'; }
  makeCode() { const b = new Uint8Array(8); crypto.getRandomValues(b); return Array.from(b, (x) => LETTERS[x % LETTERS.length]).join(''); }
  // start a room for this project and upload its files: files = [{ path, data }]
  async create(meta, files) {
    await this.connect();
    const code = this.makeCode();
    await this.db.ref(`roomMembers/${code}/${this.uid}`).set(true);
    const r = await this.db.ref('rooms/' + code).transaction((cur) => (cur === null ? { meta: { name: meta.name, language: meta.language, owner: this.uid, createdAt: this.TS } } : undefined));
    if (!r.committed) throw new Error('Could not make a team. Try again.');
    await this.attach(code);
    for (const f of files) this.publish(f.path, f.data, true);
    await this.flush();
    return code;
  }
  // look at a room before joining: returns its meta
  async peek(code) {
    await this.connect();
    const mem = this.db.ref(`roomMembers/${code}/${this.uid}`);
    await mem.set(true);
    const snap = await this.db.ref('rooms/' + code + '/meta').once('value');
    if (!snap.exists()) { await mem.remove(); throw new Error('No team with that code. Check it and try again.'); }
    return snap.val();
  }
  async attach(code) {
    if (this.ref) this.detach();
    this.room = code; this.ref = this.db.ref('rooms/' + code);
    const me = this.ref.child('members/' + this.uid);
    await me.set({ name: this.name(), joinedAt: this.TS });
    me.onDisconnect().remove();
    this.ref.child('members').on('value', (s) => { this.members = s.val() || {}; this.h.onMembers(this.members); });
    const files = this.ref.child('files');
    files.on('child_added', (s) => this.receive(s));
    files.on('child_changed', (s) => this.receive(s));
    files.on('child_removed', (s) => { const m = s.val(); if (m && m.by !== this.uid && m.path) { this.sent.delete(m.path); this.h.onRemove(m.path); } });
    const chat = this.ref.child('chat');
    this.chatQuery = chat.limitToLast ? chat.limitToLast(100) : chat;
    this.chatQuery.on('child_added', (s) => { const m = s.val(); if (m) this.h.onChat({ ...m, mine: m.uid === this.uid }); });
    this.h.onState(`Team is on. Code: ${formatCode(code)}`, 'good');
  }
  detach() {
    if (this.ref) { for (const c of ['members', 'files']) this.ref.child(c).off(); if (this.chatQuery) this.chatQuery.off(); }
    this.ref = null; this.room = ''; this.members = {}; this.sent.clear(); this.pending.clear();
  }
  async leave() {
    if (!this.ref) return;
    try { await this.ref.child('members/' + this.uid).remove(); await this.db.ref(`roomMembers/${this.room}/${this.uid}`).remove(); } catch (e) { /* offline */ }
    this.detach();
    this.h.onMembers({});
    this.h.onState('You left the team. Everything stays on your computer.', '');
  }
  // share a file: text (string) or binary (Uint8Array)
  publish(path, data, now) {
    if (!this.ref || this.applying) return;
    this.pending.set(path, data);
    clearTimeout(this.timer);
    if (!now) this.timer = setTimeout(() => this.flush(), 300);
  }
  async flush() {
    const items = [...this.pending]; this.pending.clear();
    for (const [path, data] of items) {
      if (!this.ref) return;
      const ref = this.ref.child('files/' + keyOf(path));
      try {
        if (typeof data === 'string') {
          const sig = sigOf(data);
          if (this.sent.get(path) === sig) continue;
          this.sent.set(path, sig);
          await ref.set({ path, kind: 'text', text: data, sig, by: this.uid, complete: true, at: this.TS });
        } else {
          if (data.length > MAX_FILE) { this.h.onState(`${path} is too big to share (over 12 MB).`, 'bad'); continue; }
          const s = b64(data), sig = sigOf(s);
          if (this.sent.get(path) === sig) continue;
          this.sent.set(path, sig);
          const n = Math.ceil(s.length / CHUNK);
          await ref.set({ path, kind: 'binary', chunkCount: n, sig, by: this.uid, complete: false, at: this.TS });
          for (let i = 0; i < n; i++) await ref.child('chunks/' + i).set(s.slice(i * CHUNK, (i + 1) * CHUNK));
          await ref.update({ complete: true });
        }
      } catch (e) { this.h.onState('Sharing ' + path + ' failed: ' + (e.message || e.code), 'bad'); }
    }
  }
  async receive(snap) {
    const m = snap.val();
    if (!m || !m.complete || !m.path || /(^|\/)\.\.(\/|$)|^\//.test(m.path) || this.sent.get(m.path) === m.sig) return;
    try {
      let data;
      if (m.kind === 'text') data = String(m.text ?? '');
      else {
        const chunks = (await this.ref.child('files/' + snap.key + '/chunks').once('value')).val() || {};
        let s = '';
        for (let i = 0; i < (m.chunkCount || 0); i++) { if (typeof chunks[i] !== 'string') throw new Error('part of the file is missing'); s += chunks[i]; }
        if (sigOf(s) !== m.sig) throw new Error('the file could not be checked');
        data = unb64(s);
      }
      this.sent.set(m.path, m.sig);
      this.applying = true;
      await this.h.onFile(m.path, data);
    } catch (e) { this.h.onState(`Could not receive ${m.path}: ${e.message}`, 'bad'); }
    finally { this.applying = false; }
  }
  removePath(path) { if (!this.ref) return; this.sent.delete(path); this.ref.child('files/' + keyOf(path)).remove().catch(() => {}); }
  cursor(path, line, column) { if (this.ref) this.ref.child('members/' + this.uid + '/cursor').set({ path, line, column }).catch(() => {}); }
  say(text) { if (this.ref && text.trim()) this.ref.child('chat').push({ uid: this.uid, name: this.name(), text: text.trim().slice(0, 300), at: this.TS }).catch(() => {}); }
}
