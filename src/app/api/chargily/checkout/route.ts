import { NextRequest } from "next/server";
import { dbGet, dbSet, dbUpdate, dbPush, isServerDbReady } from "@/lib/firebase/server-db";
import { chargilyBase, chargilyMode, chargilySecret } from "@/lib/chargily";
import { bearerUid, isDbKey, tooMany } from "@/lib/firebase/server-auth";

export const runtime = "nodejs";

/* ════════════════════════════════════════════════════════════
   إنشاء عملية دفع عبر Chargily Pay

   ⚠️ **المفتاح السرّي لا يغادر الخادم أبداً.** لهذا يُنشأ الدفع هنا لا
   في المتصفّح: من يملك المفتاح السرّي يستطيع إنشاء عمليات ومنح وصول
   باسمك. حزمة Chargily نفسها تقول: «للخادم فقط».

   ولا نُنشئ حزمة npm جديدة: نداء `fetch` واحد إلى نقطة موثّقة أخفّ من
   تبعية كاملة، ولا يُدخلنا في ترقيات لا نحتاجها.

   **السعر يُقرأ من قاعدة البيانات لا من الطلب.** لو أخذناه من المتصفّح
   لاستطاع أي تلميذ تعديله إلى 10 دنانير ودفعه. هذا أخطر عيب ممكن في
   بوابة دفع، فنقرأ السعر من العنصر نفسه.
════════════════════════════════════════════════════════════ */

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://baczone.app").replace(/\/+$/, "");

type ItemType = "library" | "room" | "course";

const ITEM_PATHS: Record<ItemType, string> = {
  library: "library",
  room: "rooms",
  course: "courses",
};

export async function POST(req: NextRequest) {
  const secret = chargilySecret();
  if (!secret) {
    return Response.json({ error: "الدفع الإلكتروني غير مُفعّل بعد." }, { status: 503 });
  }
  if (!isServerDbReady()) {
    // رسالة صريحة بدل 500 غامض
    return Response.json(
      { error: "إعداد الخادم ناقص (FIREBASE_DB_SECRET)." },
      { status: 503 },
    );
  }

  let body: { itemType?: string; itemId?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "طلب غير صالح." }, { status: 400 });
  }

  const itemType: ItemType =
    body.itemType === "room" ? "room" : body.itemType === "course" ? "course" : "library";
  const itemId = String(body.itemId ?? "").trim();
  /* 🔒 المعرّف يدخل في مسار القاعدة، والخادم يقرأ بسرّ يتجاوز القواعد:
     بلا هذا الفحص يشير `../..` إلى عقدة يكتبها المهاجم فيحدّد السعر بنفسه. */
  if (!isDbKey(itemId)) {
    return Response.json({ error: "بيانات ناقصة." }, { status: 400 });
  }
  /* 🔒 المشتري هو صاحب الرمز، لا اسم يُكتب في الطلب */
  const uid = await bearerUid(req);
  if (!uid) {
    return Response.json({ error: "انتهت جلسة الدخول. حدّث الصفحة أو سجّل الدخول من جديد." }, { status: 401 });
  }
  if (tooMany(`pay:${uid}`, 15, 10 * 60_000)) {
    return Response.json({ error: "محاولات كثيرة. انتظر بضع دقائق ثمّ أعد المحاولة." }, { status: 429 });
  }

  // نقرأ العنصر من قاعدة البيانات — السعر والمالك من هناك لا من الطلب
  const path = `${ITEM_PATHS[itemType]}/${itemId}`;
  const item = await dbGet<{
    title?: string; name?: string; price?: number; isPaid?: boolean;
    uploaderId?: string; ownerId?: string; uploaderName?: string; ownerName?: string;
    teacherId?: string; teacherName?: string; type?: string; status?: string;
  }>(path);
  if (!item) {
    return Response.json({ error: "العنصر غير موجود." }, { status: 404 });
  }

  /* الدورة تحمل `type` و`status` بدل `isPaid`.
     و**المنشورة وحدها تُباع**: بيع مسوّدة يعني أن يدفع تلميذ مقابل
     محتوى لم يجتز المراجعة بعد. */
  if (itemType === "course") {
    if (item.type !== "paid") {
      return Response.json({ error: "هذه الدورة مجّانية." }, { status: 400 });
    }
    if (item.status !== "published") {
      return Response.json({ error: "هذه الدورة غير متاحة للشراء حالياً." }, { status: 400 });
    }
  } else if (!item.isPaid) {
    return Response.json({ error: "هذا العنصر مجّاني." }, { status: 400 });
  }
  const price = Number(item.price) || 0;
  // الحدّ الأدنى عند Chargily 75 دج — نرفضه هنا برسالة مفهومة بدل خطأ خامّ
  if (price < 75) {
    return Response.json({ error: "السعر أقلّ من الحدّ الأدنى المسموح (75 دج)." }, { status: 400 });
  }

  const title = String(item.title ?? item.name ?? "محتوى BacZone").slice(0, 120);
  const rawOwner = item.uploaderId ?? item.ownerId ?? item.teacherId;
  const ownerId = isDbKey(rawOwner) ? rawOwner : "";
  const ownerName = String(item.uploaderName ?? item.ownerName ?? item.teacherName ?? "");

  /* سجلّ محلّي قبل الانتقال: الويب هوك يصل باسم هذا السجلّ، فنعرف
     **من اشترى وماذا** حتى لو تأخّر أو تكرّر. */
  const orderId = await dbPush("chargilyOrders", {
    uid, itemType, itemId, itemTitle: title,
    price, ownerId, ownerName,
    status: "pending",
    createdAt: Date.now(),
  });
  if (!orderId) {
    return Response.json({ error: "تعذّر إنشاء الطلب." }, { status: 500 });
  }

  const mode = await chargilyMode();
  try {
    const res = await fetch(`${chargilyBase(mode)}/checkouts`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: price,
        currency: "dzd",
        success_url: `${SITE}/pay/success?order=${orderId}&type=${itemType}&item=${itemId}`,
        failure_url: `${SITE}/pay/failed?order=${orderId}`,
        webhook_endpoint: `${SITE}/api/chargily/webhook`,
        description: `${title} — BacZone`,
        locale: "ar",
        // نمرّر هويّة الطلب: الويب هوك يعيدها إلينا فنعرف ما نفتحه
        metadata: { orderId, uid, itemType, itemId },
      }),
    });

    const data = (await res.json()) as { checkout_url?: string; id?: string; message?: string };
    if (!res.ok || !data.checkout_url) {
      await dbSet(`chargilyOrders/${orderId}/status`, "failed");
      /* 🐛 كان نصّ البوابة يصل كما هو، فقرأ التلميذ «Unauthenticated.» وظنّ
         الخلل في حسابه. 401 من Chargily يعني أنّ مفتاحنا مرفوض أو
         أنّ خدمتهم متوقّفة (كما في ديسمبر 2026)، ولا شأن للتلميذ بأيّهما. */
      console.error("[BacZone] Chargily refused checkout:", res.status, data.message);
      const ours = res.status === 401 || res.status === 403;
      return Response.json(
        {
          error: ours
            ? "الدفع بالبطاقة متوقّف مؤقّتاً عندنا، ولم يُخصم منك شيء. راسل الإدارة من الزرّ أسفله وتفتح لك الوصول."
            : "تعذّر إنشاء عملية الدفع، ولم يُخصم منك شيء. أعد المحاولة بعد قليل أو راسل الإدارة.",
        },
        { status: 502 },
      );
    }

    await dbUpdate(`chargilyOrders/${orderId}`, { checkoutId: data.id ?? "", mode });
    return Response.json({ url: data.checkout_url, orderId });
  } catch (e) {
    await dbSet(`chargilyOrders/${orderId}/status`, "failed").catch(() => {});
    // نُسجّل السبب في سجلّ الخادم: 502 وحده لا يُخبرك أين المشكلة
    console.error("[BacZone] Chargily checkout failed:", e);
    return Response.json({ error: "تعذّر الاتصال ببوابة الدفع." }, { status: 502 });
  }
}
