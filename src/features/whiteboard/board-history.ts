/* ════════════════════════════════════════════════════════════
   شريط السبورة — كلّ ما كُتب، بترتيبه، يُعاد كتسجيل فيديو

   لا تسجيل ولا طلب من الخادم: معرّف كلّ عنصر في Firebase يحمل وقت كتابته
   (أوّل ثمانية أحرف)، فمن دخل متأخّراً يرى ما فاته أيضاً. والمحو والتعديل
   يُحفظان من لحظة الدخول.

   الشريط يعرض الكتابة لا الساعة: الصمت الطويل بين جملتين يُختصر، فعشر
   دقائق من الشرح تُراجع في أقلّ من دقيقة.
   ════════════════════════════════════════════════════════════ */

export interface HistShape { id: string; kind: string; points: { x: number; y: number }[] }
interface Item<S> { s: S; at: number; till: number }
/** قطعة من الشريط: ما الذي تغيّر، ومن أين إلى أين */
interface Step { t: number; from: number; to: number }

const B64 = "-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz";
/** وقت إنشاء مفتاح Firebase، أو 0 إن لم يكن من push() */
export function keyTime(id: string): number {
  if (id.length !== 20) return 0;
  let t = 0;
  for (let i = 0; i < 8; i++) { const v = B64.indexOf(id[i]); if (v < 0) return 0; t = t * 64 + v; }
  return t > 1.6e12 && t < Date.now() + 864e5 ? t : 0;
}

const MAX_GONE = 500;

export class BoardHistory<S extends HistShape> {
  private live = new Map<string, Item<S>>();
  private gone: Item<S>[] = [];
  steps: Step[] = [];
  total = 0;

  reset() { this.live.clear(); this.gone = []; this.steps = []; this.total = 0; }

  /** حالة اللوح الآن. `first`: أوّل تحميل، فالأوقات من المفاتيح */
  sync(now: S[], first: boolean, sig: (s: S) => string, t = Date.now()) {
    const seen = new Set<string>();
    for (const s of now) {
      seen.add(s.id);
      const had = this.live.get(s.id);
      if (!had) { this.live.set(s.id, { s, at: first ? Math.min(t, keyTime(s.id)) : t, till: Infinity }); continue; }
      if (had.s === s || sig(had.s) === sig(s)) continue;
      /* السحب يرسل عشرات التعديلات: ما تلاحق منها تعديل واحد */
      if (t - had.at > 1500) { this.gone.push({ ...had, till: t }); this.live.set(s.id, { s, at: t, till: Infinity }); } else had.s = s;
    }
    for (const [id, it] of this.live) if (!seen.has(id)) { this.gone.push({ ...it, till: t }); this.live.delete(id); }
    if (this.gone.length > MAX_GONE) this.gone.splice(0, this.gone.length - MAX_GONE);
  }

  private all() { return [...this.gone, ...this.live.values()]; }

  /** يبني الشريط ممّا نعرفه الآن */
  build() {
    const at = new Map<number, number>();
    const mark = (t: number, ms: number) => { if (t) at.set(t, Math.max(at.get(t) ?? 0, ms)); };
    for (const it of this.all()) {
      mark(it.at, it.s.kind === "pen" ? Math.min(1500, Math.max(260, it.s.points.length * 16)) : 420);
      if (it.till !== Infinity) mark(it.till, 420);
    }
    let pos = 0, last = 0;
    this.steps = [...at.keys()].sort((a, b) => a - b).map((t) => {
      const from = pos + (last ? Math.min(700, Math.max(0, t - last - at.get(t)!)) : 0);
      pos = from + at.get(t)!; last = t;
      return { t, from, to: pos };
    });
    this.total = pos;
  }

  /** أين يبدأ العرض: قبل دقيقة، وإن لم يُكتب فيها شيء فقبل آخر ما كُتب */
  startPos(now = Date.now()): number {
    const i = this.steps.findIndex((s) => s.t > now - 60_000);
    const from = i >= 0 ? this.steps[i].from : this.total;
    return Math.max(0, Math.min(from, this.total - 6000));
  }

  /** ترتيب القطعة عند هذا الموضع، ومقدار ما اكتمل منها */
  stepAt(pos: number): { i: number; f: number } {
    let lo = 0, hi = this.steps.length - 1, i = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (this.steps[m].from <= pos) { i = m; lo = m + 1; } else hi = m - 1; }
    if (i < 0) return { i: -1, f: 1 };
    const s = this.steps[i];
    return { i, f: Math.min(1, (pos - s.from) / Math.max(1, s.to - s.from)) };
  }

  /** ما كان ظاهراً قبل القطعة `i`، وما يُكتب فيها. بترتيب الرسم الأصليّ */
  frame(i: number): { before: S[]; now: S[] } {
    const t = this.steps[i]?.t ?? 0;
    const vis = this.all().filter((x) => x.at <= t && x.till > t).sort((a, b) => (a.s.id < b.s.id ? -1 : 1));
    return { before: vis.filter((x) => x.at !== t).map((x) => x.s), now: t ? vis.filter((x) => x.at === t).map((x) => x.s) : [] };
  }
}

/** خطّ يُكتب أمام العين: أوّله إلى حيث وصل القلم */
export function partial<S extends HistShape>(s: S, f: number): S | null {
  if (f >= 1) return s;
  if (s.kind !== "pen") return f > 0.35 ? s : null;
  const n = (s.points.length - 1) * f, k = Math.floor(n), a = s.points[k], b = s.points[k + 1];
  return { ...s, points: [...s.points.slice(0, k + 1), ...(b ? [{ x: a.x + (b.x - a.x) * (n - k), y: a.y + (b.y - a.y) * (n - k) }] : [])] };
}

export function agoText(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 10) return "قبل لحظات";
  if (s < 60) return `قبل ${s} ثانية`;
  const m = Math.round(s / 60);
  if (m < 60) return m === 1 ? "قبل دقيقة" : m === 2 ? "قبل دقيقتين" : m <= 10 ? `قبل ${m} دقائق` : `قبل ${m} دقيقة`;
  const h = Math.round(m / 60);
  if (h < 24) return h === 1 ? "قبل ساعة" : h === 2 ? "قبل ساعتين" : h <= 10 ? `قبل ${h} ساعات` : `قبل ${h} ساعة`;
  return "من حصّة سابقة";
}
