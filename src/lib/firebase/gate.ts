import { goOffline, goOnline, type Database } from "firebase/database";

/* ════════════════════════════════════════════════════════════
   هل يتّصل هذا المتصفّح بالقاعدة مباشرة، أم عبر الوسيط (realtime/)؟

   الوسيط يتكلّم لغة Firebase نفسها، فالفرق كلّه عنوان. نسبة من الأجهزة تمرّ
   به (NEXT_PUBLIC_RTDB_GATE_SHARE من 0 إلى 100)، والجهاز نفسه يبقى على
   اختياره. وإن لم يجب الوسيط عادت الصفحة وحدها إلى Firebase، دون إعادة
   تحميل ودون أن يضيع ما لم يُحفظ بعد.

   للتجربة على جهاز واحد: localStorage["bz-rt"] = "on" أو "off".
   ════════════════════════════════════════════════════════════ */

const GATE = process.env.NEXT_PUBLIC_RTDB_GATE ?? "";
const SHARE = Number(process.env.NEXT_PUBLIC_RTDB_GATE_SHARE ?? 0);
const REST = 30 * 60_000;
const FIRST = 8_000, AGAIN = 15_000;

/** عنوان الوسيط إن كان هذا الجهاز من نصيبه، وإلّا null */
export function gateUrl(direct: string): string | null {
  if (typeof window === "undefined" || !GATE || !direct) return null;
  try {
    const mine = localStorage.getItem("bz-rt");
    if (mine === "off") return null;
    if (mine !== "on") {
      if (!(SHARE > 0) || Number(localStorage.getItem("bz-rt-rest")) > Date.now()) return null;
      let n = localStorage.getItem("bz-rt-n");
      if (n === null) localStorage.setItem("bz-rt-n", (n = String(Math.floor(Math.random() * 100))));
      if (Number(n) >= SHARE) return null;
    }
    /* المكتبة تتذكّر آخر خادم أُحيلت إليه: من عاد مرّة إلى Firebase بقي عليه أبداً */
    localStorage.removeItem(`firebase:host:${new URL(GATE).host}`);
    return `${GATE}/?ns=${new URL(direct).hostname.split(".")[0]}`;
  } catch {
    return null;      // متصفّح بلا تخزين: الطريق المعروف
  }
}

interface Connection { connected_: boolean; realtime_: unknown; establishConnectionTimer_: unknown; lastSessionId: string | null }
interface Inside { _repoInternal?: { repoInfo_?: { host: string; webSocketOnly: boolean }; persistentConnection_?: Connection | null } }

/** يراقب الوسيط: إن طال صمته والصفحة ظاهرة والشبكة موجودة، نعود إلى Firebase */
export function watchGate(db: Database, direct: string): () => void {
  let since = 0, last = Date.now();
  const timer = setInterval(() => {
    const now = Date.now(), slept = now - last > 4000;
    last = now;
    const repo = (db as unknown as Inside)._repoInternal, c = repo?.persistentConnection_;
    /* يحاول الآن، أو ينتظر محاولته التالية. صفحة لم تطلب شيئاً لا تحاول أصلاً */
    const trying = c && !c.connected_ && (c.realtime_ || c.establishConnectionTimer_);
    if (!trying || slept || document.visibilityState !== "visible" || !navigator.onLine) { since = 0; return; }
    since ||= now;
    if (now - since < (c.lastSessionId ? AGAIN : FIRST) || !repo?.repoInfo_) return;
    clearInterval(timer);
    try { localStorage.setItem("bz-rt-rest", String(now + REST)); } catch { /* بلا تخزين */ }
    goOffline(db);
    repo.repoInfo_.webSocketOnly = false;
    repo.repoInfo_.host = new URL(direct).host;
    goOnline(db);
  }, 1000);
  return () => clearInterval(timer);
}
