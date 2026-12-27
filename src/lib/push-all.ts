import "server-only";
import { unstable_cache } from "next/cache";
import { dbGet } from "@/lib/firebase/server-db";
import { isFcmReady, sendAppPush, sendLesson, withdrawPush, type AppPush } from "@/lib/firebase/fcm";
import { sendWebPush, type PushSubscription } from "@/lib/webpush-native";

/* إرسال إشعار واحد إلى أجهزة كثيرين: التطبيق أوّلاً، فمن عنده التطبيق
   لا يصله إشعاران. */

/** حدّ إشعارات الأجهزة في نداء واحد: لكلّ طلب في Workers سقف طلبات فرعية */
const MAX_PUSH = 700;
const BATCH = 25;

export interface PushUser { role?: string; pushSub?: PushSubscription; fcm?: Record<string, { t?: unknown; at?: unknown; v?: unknown }> }

const tokensOf = (u: PushUser) => Object.values(u?.fcm ?? {})
  .filter((v): v is { t: string; at?: unknown; v?: unknown } => typeof v?.t === "string" && v.t.length > 20 && v.t.length < 4096)
  .sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0)).slice(0, 3);

/** نسخة من التطبيق تبني إشعار الحصّة وتسحبه (1.1.13 فما بعدها) */
const builds = (t: { v?: unknown }) => Number(t.v) >= 2;

export async function pushAll(users: PushUser[], payload: AppPush): Promise<{ sent: number; left: number }> {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const email = process.env.VAPID_EMAIL || "mailto:admin@baczonedz.com";
  const fcm = isFcmReady();
  const jobs: { at: number; run: () => Promise<unknown> }[] = [];
  for (const u of users) {
    const tokens = fcm ? tokensOf(u) : [];
    const sub = u?.pushSub;
    if (tokens.length) for (const t of tokens) jobs.push({ at: Number(t.at) || 0, run: () => (payload.kind && builds(t) ? sendLesson(t.t, payload) : sendAppPush([t.t], payload)) });
    else if (pub && priv && sub?.endpoint) jobs.push({ at: 0, run: () => sendWebPush(sub, payload, pub, priv, email) });
  }
  /* الأحدث استعمالاً أوّلاً: إن بلغنا السقف فمن يفتح التطبيق كلّ يوم لا يفوته شيء */
  jobs.sort((a, b) => b.at - a.at);
  const now = jobs.slice(0, MAX_PUSH);
  for (let i = 0; i < now.length; i += BATCH) await Promise.allSettled(now.slice(i, i + BATCH).map((j) => j.run()));
  if (jobs.length > now.length) console.warn(`[BacZone push] بقي ${jobs.length - now.length} جهازاً فوق السقف`);
  return { sent: now.length, left: jobs.length - now.length };
}

/** يُسحب إشعار الحصّة من هواتف التطبيق بلا صوت. النسخ الأقدم من 1.1.13 لا
 *  تعرف السحب، فلا يُرسل إليها شيء. */
export async function withdrawAll(users: PushUser[], tag: string, max = MAX_PUSH): Promise<number> {
  if (!isFcmReady()) return 0;
  const tokens = users.flatMap(tokensOf).filter(builds).slice(0, max);
  for (let i = 0; i < tokens.length; i += BATCH) await Promise.allSettled(tokens.slice(i, i + BATCH).map((t) => withdrawPush(t.t, tag)));
  return tokens.length;
}

/** «انتهت الحصّة» مكان «مباشر الآن» في المتصفّح، بلا صوت (public/sw.js)، ومن
 *  التطبيق يُسحب الإشعار. ولا يُرسل إلى Safari: يوقف إشعارات من وصله دفعٌ لم يُعرض. */
export async function pushEnded(users: PushUser[], payload: Pick<AppPush, "title" | "body" | "link" | "tag" | "ttl">): Promise<void> {
  /* السقف للاثنين معاً: طلبات فرعية في نداء واحد */
  const used = payload.tag ? await withdrawAll(users, payload.tag) : 0;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return;
  const email = process.env.VAPID_EMAIL || "mailto:admin@baczonedz.com";
  const subs = users.filter((u) => !tokensOf(u).length).map((u) => u.pushSub)
    .filter((s): s is PushSubscription => Boolean(s?.endpoint) && !/\.apple\.com\//.test(s!.endpoint)).slice(0, MAX_PUSH - used);
  for (let i = 0; i < subs.length; i += BATCH) {
    await Promise.allSettled(subs.slice(i, i + BATCH).map((s) => sendWebPush(s, { ...payload, kind: "ended" }, pub, priv, email)));
  }
}

/* قراءة `users` كلّها تنزّل صور الحسابات معها (نحو ميغابايت)، والحصص كثيرة
   في اليوم: تُقرأ مرّة كلّ ثلاث ساعات، ويُحفظ ما يلزم الإشعار وحده. */
export const pushIndex = unstable_cache(
  async (): Promise<Record<string, PushUser>> => {
    const users = (await dbGet<Record<string, PushUser>>("users")) ?? {};
    const out: Record<string, PushUser> = {};
    for (const [uid, u] of Object.entries(users)) {
      if (!u || (!u.fcm && !u.pushSub)) continue;
      out[uid] = { role: u.role, ...(u.pushSub ? { pushSub: u.pushSub } : {}), ...(u.fcm ? { fcm: u.fcm } : {}) };
    }
    return out;
  },
  ["push-index-v1"],
  { revalidate: 3 * 3600, tags: ["push-index"] },
);
