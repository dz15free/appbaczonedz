import { NextResponse } from "next/server";
import { SITE_URL } from "@/lib/site-url";
import { BRANCHES } from "@/features/calculator/branches";
import { submitIndexNow } from "@/lib/indexnow";
import { isAdminRequest } from "@/lib/firebase/server-auth";

/* ════════════════════════════════════════════════════════════
   IndexNow — إبلاغ محرّكات البحث فور النشر

   المشكلة التي يحلّها: صفحة تكتبها في لوحة الإدارة قد تنتظر أسابيع
   قبل أن يمرّ عليها الزاحف. خريطة الموقع تُعرّفه بوجودها، لكنّها لا
   تُخبره أنّ شيئاً **تغيّر الآن**.

   IndexNow معيار مفتوح (Bing · Yandex · Seznam · Naver) يقبل قائمة
   روابط ويُبلّغ الشبكة كاملة بها. Google لا يشارك فيه رسمياً، لكنّ
   خريطتنا صارت ديناميكية و`lastModified` فيها حقيقي — وهو ما يعتمد
   عليه زاحف Google.

   المفتاح يُقدَّم من `/indexnow-key.txt` ومحتواه المفتاح نفسه —
   هكذا يثبت المعيار أنّك تملك النطاق. يُولَّد مرّة ويوضع في
   `INDEXNOW_KEY`.

   ⚠️ محميّ بدور الأدمن: المسار يقبل الاستدعاء من لوحة الإدارة وحدها
   بعد التحقّق من الدور في قاعدة البيانات — وإلّا صار بوقاً مفتوحاً
   يستطيع أي أحد قصف محرّكات البحث به باسم موقعك.
   ════════════════════════════════════════════════════════════ */

/* العنوان من المصدر الوحيد */
const SITE = SITE_URL;
const KEY = process.env.INDEXNOW_KEY || "";
const DB = (process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || "").replace(/\/+$/, "");

export async function POST(req: Request) {
  if (!KEY) {
    return NextResponse.json(
      { ok: false, error: "لم يُضبط INDEXNOW_KEY في متغيّرات البيئة." },
      { status: 501 },
    );
  }

  let body: { urls?: string[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "طلب غير صالح." }, { status: 400 });
  }

  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ ok: false, error: "غير مصرّح." }, { status: 403 });
  }

  const result = await submitIndexNow(Array.isArray(body.urls) ? body.urls.filter((u) => typeof u === "string") : []);
  if (result.ok) return NextResponse.json({ ok: true, status: result.status, via: result.via, count: result.count });
  if (result.status === 400 && !result.count) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
  }
  if (result.status === 502 && !result.via) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 502 });
  }
  return NextResponse.json({ ok: false, status: result.status, via: result.via, error: result.error, count: result.count });
}

/** يُرجع قائمة الروابط المرشّحة للإبلاغ — تقرؤها لوحة الإدارة */
export async function GET() {
  const urls: string[] = [
    `${SITE}/`, `${SITE}/specialties`, `${SITE}/calculate`,
    ...BRANCHES.map((b) => `${SITE}/calculate/${b.slug}`),
    `${SITE}/tools`, `${SITE}/tools/weighted-average`, `${SITE}/courses`,
  ];
  if (DB) {
    try {
      const res = await fetch(`${DB}/guide/specialities.json`, { cache: "no-store" });
      if (res.ok) {
        const val = (await res.json()) as Record<string, { permalink?: string; intro?: string; draft?: boolean }> | null;
        for (const [id, c] of Object.entries(val ?? {})) {
          if (!c?.intro?.trim() || c?.draft === true) continue;
          urls.push(`${SITE}/specialties/${(c.permalink?.trim() || id).replace(/^\/+|\/+$/g, "")}`);
        }
      }
    } catch { /* نتجاهل: القائمة الأساسية تكفي */ }
  }
  return NextResponse.json({ urls, ready: Boolean(KEY) });
}
