import "server-only";
import { SITE_URL } from "@/lib/site-url";

/* ════════════════════════════════════════════════════════════
   إرسال روابط إلى IndexNow — مصدر واحد

   كان الإرسال داخل مسار `/api/indexnow` وحده. صار هنا كي يستعمله أيضاً
   نشر صفحات المكتبة العامّة (`/api/library/seo`) فور الموافقة عليها،
   بالمنطق نفسه: الروابط مقيّدة بنطاقنا، والتجربة على المحرّك التالي
   عند 429 أو عطل خادم (حدّ IndexNow يُحسب لعنوان IP المُرسِل، وعناوين
   Workers مشتركة).
   ════════════════════════════════════════════════════════════ */

const ENDPOINTS = [
  "https://api.indexnow.org/IndexNow",
  "https://www.bing.com/indexnow",
  "https://yandex.com/indexnow",
];

export interface IndexNowResult { ok: boolean; status: number; via: string; count: number; error?: string }

export function isIndexNowReady(): boolean {
  return Boolean(process.env.INDEXNOW_KEY);
}

export async function submitIndexNow(input: string[]): Promise<IndexNowResult> {
  const key = process.env.INDEXNOW_KEY || "";
  const urls = input
    .map((u) => (u.startsWith("http") ? u : `${SITE_URL}${u.startsWith("/") ? u : `/${u}`}`))
    .filter((u) => u === SITE_URL || u.startsWith(`${SITE_URL}/`))
    .slice(0, 10000);
  if (!key) return { ok: false, status: 501, via: "", count: urls.length, error: "لم يُضبط INDEXNOW_KEY في متغيّرات البيئة." };
  if (!urls.length) return { ok: false, status: 400, via: "", count: 0, error: "لا روابط صالحة." };

  const payload = JSON.stringify({
    host: new URL(SITE_URL).host,
    key,
    keyLocation: `${SITE_URL}/indexnow-key.txt`,
    urlList: urls,
  });

  let status = 0;
  let via = "";
  for (const endpoint of ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: payload,
      });
      status = res.status;
      via = new URL(endpoint).host;
      // ٢٠٠ أو ٢٠٢ كلاهما نجاح في هذا المعيار
      if (status === 200 || status === 202) return { ok: true, status, via, count: urls.length };
      if (status !== 429 && status < 500) break;
    } catch { /* تعذّر الاتصال بهذا المحرّك: نجرّب التالي */ }
  }

  if (!status) return { ok: false, status: 502, via, count: urls.length, error: "تعذّر الاتصال بـ IndexNow." };
  const error = status === 429
    ? "رفضت محرّكات البحث الطلب مؤقتاً (رمز 429: حدّ الطلبات لعنوان الخادم، لا خلل في موقعك). أعد المحاولة بعد ساعة — وخريطة الموقع تكفي في الأثناء."
    : undefined;
  return { ok: false, status, via, count: urls.length, error };
}
