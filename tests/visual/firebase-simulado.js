// Firebase SIMULADO, usado SÓ nos testes visuais (Playwright troca os arquivos do gstatic por este).
// Nunca é carregado no site publicado. Os dados vêm de window.__DEMO (tests/visual/dados-demo.js).
const G = globalThis;
G.__db ||= new Map(); // caminho -> objeto
G.__authUser ||= null;
try { G.__demoLogado ||= sessionStorage.getItem("__demoLogado"); } catch { /* sem storage */ }

export class Timestamp {
  constructor(ms) { this._ms = ms; }
  static fromMillis(ms) { return new Timestamp(ms); }
  static now() { return new Timestamp(Date.now()); }
  toMillis() { return this._ms; }
  toDate() { return new Date(this._ms); }
}
const SERVER = { __server: true };
if (G.__DEMO?.docs && !G.__semeado) {
  G.__semeado = true;
  for (const [path, d] of Object.entries(G.__DEMO.docs)) {
    const o = {}; for (const [k, v] of Object.entries(d)) o[k] = v && typeof v === "object" && "__ts" in v ? Timestamp.fromMillis(v.__ts) : v;
    G.__db.set(path, o);
  }
}
export const serverTimestamp = () => SERVER;
const val = (v) => (v && typeof v.toMillis === "function" ? v.toMillis() : v);
const resolver = (obj) => { const o = {}; for (const [k, v] of Object.entries(obj)) o[k] = v === SERVER ? Timestamp.now() : v; return o; };

// ---------- app ----------
const apps = [];
export function initializeApp(cfg, nome = "[DEFAULT]") { const a = { name: nome, options: cfg }; apps.push(a); return a; }
export const getApps = () => apps;

// ---------- auth ----------
function novoAuth(app) {
  return { app, currentUser: null, _ouvintes: [] };
}
const authPadrao = novoAuth(null);
export function getAuth() { if (G.__demoLogado && !authPadrao.currentUser) authPadrao.currentUser = usuarioDemo(G.__demoLogado); return authPadrao; }
export const initializeAuth = (app) => novoAuth(app);
export const inMemoryPersistence = {};
function usuarioDemo(uid) { return { uid, email: G.__DEMO?.contas?.[uid]?.email || "", getIdToken: async () => "token-demo" }; }
export function onAuthStateChanged(auth, cb) { setTimeout(() => cb(auth.currentUser), 0); return () => {}; }
export async function signInWithEmailAndPassword(auth, email) {
  const uid = Object.keys(G.__DEMO.contas).find((u) => G.__DEMO.contas[u].email === email);
  if (!uid) { const e = new Error("credencial"); e.code = "auth/invalid-credential"; throw e; }
  auth.currentUser = usuarioDemo(uid);
  if (auth === authPadrao) { G.__demoLogado = uid; try { sessionStorage.setItem("__demoLogado", uid); } catch { /* */ } }
  return { user: auth.currentUser };
}
export async function signOut(auth) { auth.currentUser = null; if (auth === authPadrao) { G.__demoLogado = null; try { sessionStorage.removeItem("__demoLogado"); } catch { /* */ } } }
export async function sendPasswordResetEmail() {}
export const EmailAuthProvider = { credential: (email, senha) => ({ email, senha }) };
export async function reauthenticateWithCredential(user, cred) { if (cred.senha === "errada") { const e = new Error("x"); e.code = "auth/invalid-credential"; throw e; } return { user }; }
export async function updatePassword() {}
export async function createUserWithEmailAndPassword(auth, email) { const uid = "u" + Math.random().toString(36).slice(2, 10); G.__DEMO.contas[uid] = { email }; auth.currentUser = usuarioDemo(uid); return { user: auth.currentUser }; }

// ---------- firestore ----------
export const getFirestore = () => ({ tipo: "db" });
const juntar = (partes) => partes.filter((p) => typeof p === "string").join("/");
export function collection(db, ...partes) { return { tipo: "colecao", path: juntar(partes) }; }
export function doc(base, ...partes) {
  if (base?.tipo === "colecao" && !partes.length) return { tipo: "doc", path: `${base.path}/${"d" + Math.random().toString(36).slice(2, 12)}` };
  const path = base?.tipo === "colecao" ? `${base.path}/${juntar(partes)}` : juntar(partes);
  return { tipo: "doc", path, id: path.split("/").pop() };
}
const snapDoc = (path) => { const d = G.__db.get(path); return { id: path.split("/").pop(), ref: { path }, exists: () => !!d, data: () => (d ? { ...d } : undefined) }; };
export async function getDoc(ref) { await espera(); return snapDoc(ref.path); }
export const where = (campo, op, valor) => ({ t: "where", campo, op, valor });
export const orderBy = (campo, dir = "asc") => ({ t: "orderBy", campo, dir });
export const limit = (n) => ({ t: "limit", n });
export const query = (col, ...c) => ({ ...col, c });
export async function getDocs(q) {
  await espera();
  const prof = q.path.split("/").length;
  let docs = [...G.__db.keys()].filter((k) => k.startsWith(q.path + "/") && k.split("/").length === prof + 1).map(snapDoc);
  for (const c of q.c || []) {
    if (c.t === "where") docs = docs.filter((d) => { const a = val(d.data()[c.campo]), b = val(c.valor); return c.op === "==" ? a === b : c.op === ">=" ? a >= b : c.op === "<" ? a < b : c.op === "<=" ? a <= b : c.op === ">" ? a > b : true; });
  }
  for (const c of q.c || []) if (c.t === "orderBy") docs.sort((x, y) => (val(x.data()[c.campo]) > val(y.data()[c.campo]) ? 1 : -1) * (c.dir === "desc" ? -1 : 1));
  for (const c of q.c || []) if (c.t === "limit") docs = docs.slice(0, c.n);
  return { docs, size: docs.length, empty: !docs.length, forEach: (f) => docs.forEach(f) };
}
export async function addDoc(col, dados) { const r = doc(col); G.__db.set(r.path, resolver(dados)); await espera(); return { id: r.path.split("/").pop(), path: r.path }; }
export async function setDoc(ref, dados, opt) { const atual = opt?.merge ? G.__db.get(ref.path) || {} : {}; G.__db.set(ref.path, { ...atual, ...resolver(dados) }); await espera(); }
export async function updateDoc(ref, dados) { if (!G.__db.has(ref.path)) { const e = new Error("não existe"); e.code = "not-found"; throw e; } G.__db.set(ref.path, { ...G.__db.get(ref.path), ...resolver(dados) }); await espera(); }
export async function deleteDoc(ref) { G.__db.delete(ref.path); await espera(); }
export function writeBatch() {
  const ops = [];
  return { set: (r, d, o) => ops.push(() => setDoc(r, d, o)), update: (r, d) => ops.push(() => updateDoc(r, d)), delete: (r) => ops.push(() => deleteDoc(r)), commit: async () => { for (const f of ops) await f(); } };
}
export async function runTransaction(db, fn) {
  const ops = [];
  const tx = { get: (r) => getDoc(r), set: (r, d) => { ops.push(() => setDoc(r, d)); return tx; }, update: (r, d) => { ops.push(() => updateDoc(r, d)); return tx; } };
  const res = await fn(tx);
  for (const f of ops) await f();
  return res;
}
const espera = () => new Promise((r) => setTimeout(r, 15));
