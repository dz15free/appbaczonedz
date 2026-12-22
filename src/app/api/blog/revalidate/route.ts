import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { isAdminRequest } from "@/lib/firebase/server-auth";

/* ════════════════════════════════════════════════════════════
   إبطال التخزين المؤقّت عند النشر — هذا ما يُغنيك عن إعادة النشر

   الدورة التي طلبتها:
     لوحة الإدارة → حفظ → نشر → Firebase → **هذا المسار** → المقال حيّ

   بلا هذا المسار يبقى المقال مخفيّاً حتى تنتهي مدّة `revalidate`
   (عشر دقائق) — وهو انتظارٌ لا معنى له بعد ضغطة «نشر».

   ── الحماية ──
   المسار يُبطل تخزين صفحات عامّة، فلو تُرك مفتوحاً لأمكن قصفُه
   لإجبار الخادم على إعادة بناء الصفحات مراراً (استنزاف). فيُتحقّق من
   أنّ المستدعي **أدمن فعلاً**: هويّته من رمز الدخول ودوره من قاعدة البيانات — وهو
   نفس الحارس المستعمل في `/api/indexnow`، لا اختراع جديد.

   ولا نكتفي برمز المصادقة: الرمز يُثبت الهويّة لا الصلاحية.
   ════════════════════════════════════════════════════════════ */

export async function POST(req: Request) {
  let body: { slug?: string; oldSlug?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "bad_json" }, { status: 400 });
  }

  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
  }

  const paths = ["/blog"];
  if (body.slug) paths.push(`/blog/${body.slug}`);
  /* الرابط القديم يُبطَل أيضاً: بلا ذلك تبقى نسخته المخزّنة تعرض
     المقال بدل أن تُحوّل إلى رابطه الجديد. */
  if (body.oldSlug && body.oldSlug !== body.slug) paths.push(`/blog/${body.oldSlug}`);

  for (const p of paths) {
    try { revalidatePath(p); } catch { /* مسار غير مبنيّ بعد — لا ضرر */ }
  }
  /* خريطة الموقع تُبطَل كذلك، وإلّا بقي المقال الجديد خارجها */
  try { revalidatePath("/blog/sitemap.xml"); } catch { /* تجاهل */ }

  return NextResponse.json({ ok: true, revalidated: paths });
}
