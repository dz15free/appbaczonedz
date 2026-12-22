// استدعاءات Cloudflare Realtime عبر الخادم الوسيط /api/realtime
import { authHeader } from "@/lib/firebase/auth-header";

const API = "/api/realtime";


/** خطأ من خادم الصوت — `code` يميّز «غير مُعدّ» عن أخطاء الشبكة */
export class RealtimeError extends Error {
  constructor(message: string, public code?: string, public status?: number) {
    super(message);
    this.name = "RealtimeError";
  }
}

/* ════════════════════════════════════════════════════════════
   🐛 Cloudflare يُرجع أخطاء المسارات **بحالة HTTP 200**:

     { "tracks": [{ "errorCode": "...", "errorDescription": "..." }] }

   فـ`res.ok` وحده يقول «نجح» والمسار لم يُنشر ولم يُسحب. كان هذا
   أحد أسباب «الميكروفون أخضر ولا أحد يسمع». نفحص الآن الجسم كلّه.
   ════════════════════════════════════════════════════════════ */
async function parse(res: Response, what: string, allowTrackErrors = false): Promise<any> {
  let data: any = null;
  try { data = await res.json(); } catch { /* جسم فارغ */ }
  if (!res.ok) {
    const msg = data?.error || data?.errorDescription || `${what} failed: ${res.status}`;
    throw new RealtimeError(msg, data?.code || data?.errorCode, res.status);
  }
  if (data?.errorCode) {
    throw new RealtimeError(data.errorDescription || data.errorCode, data.errorCode, res.status);
  }
  if (!allowTrackErrors) {
    const bad = firstTrackError(data);
    if (bad) throw bad;
  }
  return data;
}

/** أوّل خطأ على مستوى المسار داخل ردّ ناجح (HTTP 200) — أو null */
export function firstTrackError(data: any): RealtimeError | null {
  if (!Array.isArray(data?.tracks)) return null;
  const bad = data.tracks.find((t: any) => t?.errorCode);
  return bad ? new RealtimeError(bad.errorDescription || bad.errorCode, bad.errorCode) : null;
}

export async function newSession(): Promise<string> {
  /* الخادم يشترط الدخول: الجلسة تُحسب على حصّة المنصّة */
  const res = await fetch(`${API}/sessions/new`, {
    method: "POST",
    headers: await authHeader(),
  });
  const data = await parse(res, "newSession");
  if (!data?.sessionId) throw new RealtimeError("no sessionId");
  return data.sessionId as string;
}

/* `allowTrackErrors`: يُرجع الردّ ولو فشل مسارٌ داخله، ليُكمل المُنادي التفاوض أوّلاً.
   🐛 v8: سحب مسارٍ لم يصل بعد (`empty_track_error`) يأتي **ومعه** عرض SDP
   (`requiresImmediateRenegotiation`). رمي الخطأ قبل الإجابة عن العرض يترك جلسة
   Cloudflare عالقةً تنتظر جواباً لن يصل — فيفشل كلّ طلب بعده حتى إعادة تحميل الصفحة. */
export async function pushTracks(sessionId: string, body: any, opts?: { allowTrackErrors?: boolean }): Promise<any> {
  const res = await fetch(`${API}/sessions/${sessionId}/tracks/new`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return parse(res, "tracks/new", opts?.allowTrackErrors);
}

export async function renegotiate(sessionId: string, sessionDescription: any): Promise<any> {
  const res = await fetch(`${API}/sessions/${sessionId}/renegotiate`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionDescription }),
  });
  return parse(res, "renegotiate");
}

/* ════════════════════════════════════════════════════════════
   خوادم ICE — STUN دائماً، وTURN إن أُعدّ على الخادم

   STUN يكفي أغلب الشبكات لأنّ خادم Cloudflare عنوانه عامّ. لكنّ
   شبكات المدارس والشركات وبعض شبكات Wi-Fi العامّة تحجب UDP كلّه،
   وهناك لا يمرّ الصوت إلّا عبر TURN على المنفذ 443. تُجلب مرّة
   واحدة لكل صفحة.
   ════════════════════════════════════════════════════════════ */
let icePromise: Promise<RTCIceServer[]> | null = null;

export function getIceServers(): Promise<RTCIceServer[]> {
  if (!icePromise) {
    icePromise = authHeader()
      .then((headers) => fetch(`${API}/ice`, { cache: "no-store", headers }))
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list = Array.isArray(d?.iceServers) ? (d.iceServers as RTCIceServer[]) : [];
        /* بلا دخول يعطي الخادم STUN وحده: لا نحفظه، فيأخذ TURN بعد دخوله */
        if (!list.some((s) => [s.urls].flat().some((u) => u.startsWith("turn")))) icePromise = null;
        return list.length ? list : [{ urls: "stun:stun.cloudflare.com:3478" }];
      })
      .catch(() => {
        icePromise = null;   // فشلٌ عابر لا يُحفظ
        return [{ urls: "stun:stun.cloudflare.com:3478" }];
      });
  }
  return icePromise;
}

/* ── تبديل طبقة الشاشة عند المشاهد (simulcast) ──
   الشاشة تُرسل بطبقتين: «f» كاملة و«h» بنصف الدقّة. المشاهد الذي ضعفت
   شبكته ينزل إلى «h» وحده، ولا يتأثّر غيره ولا الصوت. */
export async function updateTracks(sessionId: string, tracks: { mid: string; simulcast: { preferredRid: string } }[]): Promise<any> {
  const res = await fetch(`${API}/sessions/${sessionId}/tracks/update`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tracks }),
  });
  return parse(res, "tracks/update", true);
}
