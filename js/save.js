// 진행 저장. 이 브라우저에 두고, claude.ai에서 열었으면 계정에도 남긴다. 저장이 막혀 있어도 게임은 돌아간다.
const KEY = 'goblin-defense';
let ref = null, pending = null, busy = false, timer = 0;

export function local() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }
// 계정에 저장된 기록. 없거나 쓸 수 없으면 null
export async function remote() {
  try {
    if (!window.claude?.use) return null;
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]), id = await user?.id();
    if (!db || !id) return null;
    ref = db.doc(`data/users/${id}/progress`);
    const snap = await ref.get();
    if (pending) flush();
    return snap.exists ? JSON.parse(snap.data().json) : null;
  } catch { return null; }
}
async function flush() {
  if (!ref || busy || !pending) return;
  busy = true; const json = JSON.stringify(pending); pending = null;
  try { await ref.set({ json }); } catch { /* 다음 저장 때 다시 */ }
  busy = false;
  if (pending) later();
}
const later = () => { clearTimeout(timer); timer = setTimeout(flush, 2500); };
export function store(game) {
  pending = { at: Date.now(), game };
  try { localStorage.setItem(KEY, JSON.stringify(pending)); } catch { /* 저장 불가 */ }
  later();
}
