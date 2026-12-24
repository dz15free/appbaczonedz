import { NextRequest } from "next/server";
import crypto from "crypto";
import { dbGet, dbSet, dbUpdate, dbPush, isServerDbReady } from "@/lib/firebase/server-db";
import { isDbKey } from "@/lib/firebase/server-auth";
import { chargilySecret } from "@/lib/chargily";
import { itemPath } from "@/features/paid/item-link";

export const runtime = "nodejs";

/* ════════════════════════════════════════════════════════════
   ويب هوك Chargily — منح الوصول بعد الدفع

   **هذه أخطر نقطة في النظام كلّه**: من يستطيع تزوير نداء إليها يمنح
   نفسه كل المحتوى المدفوع مجّاناً. ولذلك:

   1. **نتحقّق من التوقيع أوّلاً** — HMAC-SHA256 للجسم الخامّ بالمفتاح
      السرّي. بلا توقيع صحيح لا نقرأ الجسم أصلاً.
   2. **نقرأ الجسم خامّاً** (`req.text()`) لا مُحلَّلاً: أي إعادة ترتيب
      أو تنسيق تُغيّر البايتات فيفشل التوقيع الصحيح.
   3. **`timingSafeEqual`** لا `===`: المقارنة العادية تنتهي عند أوّل
      اختلاف، وفرق الزمن يسمح نظرياً بتخمين التوقيع حرفاً حرفاً.
   4. **السعر والعنصر من سجلّ الطلب** لا من حمولة الويب هوك.
   5. **إعادة الإرسال آمنة**: Chargily قد يُعيد الإرسال عند تأخّر
      الردّ، فنتجاهل الطلب المُعالَج مسبقاً بدل منح وصول مرّتين.
════════════════════════════════════════════════════════════ */

const SECRET = chargilySecret();

function verify(rawBody: string, signature: string): boolean {
  if (!SECRET || !signature) return false;
  const computed = crypto.createHmac("sha256", SECRET).update(rawBody, "utf8").digest("hex");
  const a = Buffer.from(computed, "utf8");
  const b = Buffer.from(signature, "utf8");
  // الطولان يجب أن يتساويا قبل timingSafeEqual وإلّا رمى استثناءً
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** كود الوصل من رقم الطلب: إعادة إرسال الويب هوك تعطي الكود نفسه لا كوداً ثانياً */
function receiptCode(orderId: string): string {
  const hex = crypto.createHmac("sha256", SECRET).update(`code:${orderId}`, "utf8").digest("hex").toUpperCase();
  return `BZ-${hex.slice(0, 5)}-${hex.slice(5, 10)}`;
}

/* وصل الشراء رسالةً من الإدارة في حساب المشتري، في محادثة الدفع نفسها.
   المحتوى مفتوح له أصلاً؛ الكود مقفل على حسابه، فلا ينفع غيره. */
async function sendReceipt(orderId: string, code: string, o: {
  uid: string; itemType: "library" | "room" | "course"; itemId: string; itemTitle: string; price: number;
}): Promise<string> {
  const support = await dbGet<{ adminUid?: string; adminName?: string }>("settings/support");
  const admin = support?.adminUid;
  if (!isDbKey(admin) || admin === o.uid) return "";
  const now = Date.now();
  const text = [
    "تمّ الدفع بنجاح، شكراً لك.",
    `${o.itemTitle}: ${o.price.toLocaleString("en-US")} دج`,
    "",
    "المحتوى مفتوح الآن في حسابك، ولا تحتاج الكود إلّا إن طُلب منك. هو خاصّ بحسابك ولا يعمل في حساب آخر.",
    `https://baczone.app${itemPath(o.itemType, o.itemId)}`,
  ].join("\n");
  const thread = `${[o.uid, admin].sort().join("_")}_pay`;
  /* الكود وحده أوّلاً ليُنسخ بلمسة، ثمّ الوصل والرابط */
  await dbSet(`dms/${thread}/messages/receipt_${orderId}_code`, { senderId: admin, text: code, createdAt: now });
  await dbSet(`dms/${thread}/messages/receipt_${orderId}`, { senderId: admin, text, createdAt: now + 1 });
  const lastText = `وصل الدفع: ${o.itemTitle}`;
  await dbUpdate(`dmThreads/${o.uid}/${admin}_pay`, { name: `${support?.adminName || "BaczoneDz"} — الدفع`, lastText, lastAt: now });
  const buyer = await dbGet<string>(`users/${o.uid}/name`).catch(() => null);
  await dbUpdate(`dmThreads/${admin}/${o.uid}_pay`, { name: `${buyer || "تلميذ"} — الدفع`, lastText, lastAt: now });
  return `/messages/${admin}_pay`;
}

export async function POST(req: NextRequest) {
  if (!SECRET) return new Response("not configured", { status: 503 });
  /* الويب هوك يناديه Chargily لا المستخدم — فلا هويّة إطلاقاً.
     بلا سرّ قاعدة البيانات لا يستطيع منح الوصول، و**503 مقصودة** كي
     يُعيد Chargily الإرسال بدل أن تضيع عملية مدفوعة. */
  if (!isServerDbReady()) return new Response("db not configured", { status: 503 });

  const signature = req.headers.get("signature") ?? "";
  const raw = await req.text();

  if (!verify(raw, signature)) {
    // 403 بلا تفصيل: لا نُعلم المهاجم أين أخطأ
    return new Response("invalid signature", { status: 403 });
  }

  let event: { type?: string; data?: { metadata?: Record<string, unknown>; status?: string } };
  try {
    event = JSON.parse(raw);
  } catch {
    return new Response("bad json", { status: 400 });
  }

  // نتعامل مع الدفع الناجح فقط؛ الباقي نردّ عليه 200 كي لا يُعيد الإرسال
  if (event.type !== "checkout.paid") return new Response("ignored", { status: 200 });

  const meta = (event.data?.metadata ?? {}) as {
    orderId?: string; uid?: string; itemType?: string; itemId?: string;
  };
  const orderId = String(meta.orderId ?? "");
  if (!isDbKey(orderId)) return new Response("no order", { status: 200 });

  try {
    const order = await dbGet<{
      uid: string; itemType: "library" | "room" | "course"; itemId: string; itemTitle: string;
      price: number; ownerId?: string; ownerName?: string; status?: string;
    }>(`chargilyOrders/${orderId}`);
    if (!order) return new Response("unknown order", { status: 200 });
    /* الطلب كتبه خادمنا بعد الفحص؛ نتأكّد مرّة أخيرة قبل منح أيّ وصول */
    if (!isDbKey(order.uid) || !isDbKey(order.itemId) || !["library", "room", "course"].includes(order.itemType)) {
      return new Response("bad order", { status: 200 });
    }

    // إعادة إرسال: مُعالَج مسبقاً — نردّ 200 ولا نمنح مرّتين
    if (order.status === "paid") return new Response("already handled", { status: 200 });

    /* منح الوصول: نكتب في `purchases` بنفس شكل نظام الأكواد القائم،
       فيقرأه كل ما هو مبنيّ عليه بلا تعديل. */
    const grantId = `chargily_${orderId}`;
    await dbSet(`purchases/${order.uid}/${order.itemType}/${order.itemId}`, grantId);
    /* ⚠️ المسار `userAccess` لا `access`: هذا ما تقرؤه الواجهة فعلاً
       (`listenHasAccess`). كتابته في مسار آخر تعني أن يدفع التلميذ
       ولا يُفتح له شيء — وهو أسوأ عطب ممكن هنا. */
    await dbSet(`userAccess/${order.uid}/${order.itemType}/${order.itemId}`, grantId);

    /* ── العمولة تُحسب **لحظة الدفع** لا وقت العرض ──
       لو حسبناها عند فتح اللوحة لتغيّرت أرباح مبيعات قديمة كلّما عدّل
       الأدمن النسبة — وهذا ظلم للأستاذ. النسبة تُجمَّد مع العملية. */
    const pct = Math.max(0, Math.min(100, Number(await dbGet<number>("settings/commissionPct")) || 0));
    const commission = Math.round((order.price * pct) / 100);
    const net = order.price - commission;

    /* كود الوصل يحمل معرّف المنح نفسه، ومستعمل باسم المشتري من البداية */
    const code = receiptCode(orderId);
    await dbSet(`accessCodes/${grantId}`, {
      code, via: "chargily", itemType: order.itemType, itemId: order.itemId, itemTitle: order.itemTitle,
      price: order.price, commissionPct: pct, ownerId: order.ownerId ?? "", ownerName: order.ownerName ?? "",
      createdBy: "chargily", createdAt: Date.now(), redeemedBy: order.uid, redeemedAt: Date.now(),
    });
    await dbSet(`accessCodeLookup/${code}`, grantId);

    /* مرآة لكل أستاذ: `teacherSales/{ownerId}/{orderId}`.
       لماذا مرآة بدل استعلام على السجلّ العامّ: قواعد قاعدة البيانات لا
       تُصفّي القراءة بالحقول، فإتاحة السجلّ العامّ للأستاذ تعني أن يرى
       مبيعات غيره. المرآة تُريه ما يخصّه وحده. */
    if (order.ownerId) {
      await dbSet(`teacherSales/${order.ownerId}/${orderId}`, {
        buyerUid: order.uid,
        itemType: order.itemType,
        itemId: order.itemId,
        itemTitle: order.itemTitle,
        price: order.price,
        commissionPct: pct,
        commission,
        net,
        method: "chargily",
        settled: false,          // الأدمن يُعلّمها بعد التحويل الفعلي
        paidAt: Date.now(),
      });
    }

    // سجلّ للأستاذ والإدارة: من اشترى وبكم ومتى
    await dbSet(`chargilyPayments/${orderId}`, {
      uid: order.uid,
      itemType: order.itemType,
      itemId: order.itemId,
      itemTitle: order.itemTitle,
      price: order.price,
      ownerId: order.ownerId ?? "",
      ownerName: order.ownerName ?? "",
      method: "chargily",
      commissionPct: pct,
      commission,
      net,
      settled: false,
      paidAt: Date.now(),
    });

    await dbUpdate(`chargilyOrders/${orderId}`, { status: "paid", paidAt: Date.now() });

    /* الرسالة مساعدة: من دفع فُتح له، ولو تعذّرت */
    await sendReceipt(orderId, code, order).catch((e) => console.error("[BacZone] receipt message:", e));

    /* إشعار التلميذ — نظام الإشعارات القائم نفسه.
       من دفع يجب أن يجد إشعاراً يفتح ما دفع مقابله مباشرة، لا أن يبحث
       عنه في القائمة. */
    await dbPush(`notifications/${order.uid}`, {
      type: order.itemType === "course" ? "course" : "purchase",
      text:
        order.itemType === "course"
          ? `تمّ الدفع بنجاح — دورة «${order.itemTitle}» صارت متاحة لك.`
          : `تمّ الدفع بنجاح — «${order.itemTitle}» صار متاحاً لك.`,
      link: itemPath(order.itemType, order.itemId),
      read: false,
      createdAt: Date.now(),
    }).catch(() => { /* الإشعار مساعد لا شرط للوصول */ });

    return new Response("ok", { status: 200 });
  } catch {
    /* 500 مقصود: Chargily يُعيد الإرسال عند الفشل، فلا تضيع عملية دفع
       بسبب انقطاع مؤقّت في قاعدة البيانات. */
    return new Response("retry", { status: 500 });
  }
}
