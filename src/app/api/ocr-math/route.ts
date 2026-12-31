import { NextRequest } from "next/server";
import { thinkingFor } from "@/features/ai/gemini";
import { bearerUid, tooMany } from "@/lib/firebase/server-auth";

export const runtime = "nodejs";

/* ════════════════════════════════════════════════════════════
   Math Write — من خطّ اليد إلى معادلة

   الأستاذ يرسم `x + x²` بخطّ يده، فتخرج المعادلة مكتوبة رياضياً.

   لماذا هذا المسار تحديداً:
   • لا خدمة جديدة ولا تكلفة — نستعمل **نفس مفتاح `GEMINI_API_KEY`**
     ونفس النموذج الذي تعمل به «الخبّاشة». وهو متعدّد الوسائط: يقرأ
     الصور ويُخرج LaTeX.
   • لا حزمة npm — KaTeX محمّل عندنا من CDN أصلاً لعرض النتيجة.

   القصّ يتمّ **في المتصفّح** فلا نرفع اللوح كلّه، بل مستطيل المعادلة
   وحده: أخفّ على شبكة التلميذ وأدقّ في القراءة.
════════════════════════════════════════════════════════════ */

const KEY = process.env.GEMINI_API_KEY;
const MODELS = ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-3.1-flash-lite"];

/* التعليمات صارمة عمداً: أيّ شرح أو أسوار كود تُفسد الإخراج، لأنّ
   الناتج يُمرَّر مباشرة إلى KaTeX. */
const PROMPT = `أنت محرّك تعرّف على المعادلات الرياضية المكتوبة بخطّ اليد.

في الصورة معادلة أو تعبير رياضي مكتوب بخطّ اليد.

أخرج **LaTeX فقط** يمثّل ما هو مكتوب — بلا أيّ شرح، بلا مقدّمة،
بلا أسوار كود (\`\`\`)، بلا $ أو $$ حول الناتج.

قواعد:
- الأسس: x^{2} — الكسور: \\frac{a}{b} — الجذور: \\sqrt{x}
- التكامل \\int — المجموع \\sum — النهاية \\lim — الحروف اليونانية \\alpha \\beta \\theta
- إن كان المكتوب غير واضح أو ليس رياضياً، أخرج الكلمة: UNCLEAR
- لا تُصحّح المعادلة ولا تحلّها — انسخ ما هو مكتوب حرفياً.`;

/* السبورة كلّها: نصّ عربيّ ومعادلات معاً. الإكمال من الذاكرة ممنوع صراحةً:
   آية أو حديث يُكمله النموذج من عنده خطأ لا يُغتفر، والناقص يُعلَّم [؟]. */
const BOARD_PROMPT = `أنت تنسخ ما كُتب بخطّ اليد على سبورة قسم في ثانوية جزائرية (عربية أو فرنسية أو إنجليزية، ومعادلات).

أخرج النصّ وحده، سطراً مقابل كلّ سطر، من الأعلى إلى الأسفل، بلا مقدّمة ولا شرح ولا أسوار كود ولا علامات Markdown.

قواعد:
- انسخ المكتوب حرفياً. لا تصحّح، لا تحلّ، لا تلخّص، لا تترجم، ولا تُضف كلمة ليست في الصورة.
- لا تُكمل أبداً من ذاكرتك، وخاصّة الآيات والأحاديث والأبيات: ما لا تقرؤه بوضوح اكتب مكانه [؟].
- المعادلات برموز عاديّة تُقرأ في رسالة: x² و x₁ و √(x+1) و (a+b)/2 و lim[x→+∞] و ∫ و ≤ و ⇒. لا LaTeX ولا $.
- الرسم والأسهم والأشكال بلا كتابة تُهمَل.
- إن لم يكن في الصورة أيّ كتابة تُقرأ، أخرج الكلمة: UNCLEAR`;

export async function POST(req: NextRequest) {
  if (!KEY) {
    return Response.json({ error: "مفتاح GEMINI_API_KEY مفقود." }, { status: 500 });
  }

  /* 🔒 لحسابات المنصّة وحدها وبحدّ: كان المسار مفتوحاً، فيستطيع أيّ موقع
     أن يستهلك حصّة Gemini التي تعمل بها الخبّاشة. */
  const uid = await bearerUid(req);
  if (!uid) return Response.json({ error: "سجّل الدخول أوّلاً." }, { status: 401 });
  if (tooMany(`ocr:${uid}`, 40, 10 * 60_000)) {
    return Response.json({ error: "طلبات كثيرة. انتظر بضع دقائق." }, { status: 429 });
  }

  let image = "", board = false;
  try {
    const body = await req.json();
    board = body.mode === "board";
    image = typeof body.image === "string" ? body.image : "";
  } catch {
    return Response.json({ error: "طلب غير صالح." }, { status: 400 });
  }

  // نقبل data URL أو base64 خاماً
  const b64 = image.includes(",") ? image.split(",")[1] : image;
  if (!b64 || b64.length < 100) {
    return Response.json({ error: "لا صورة." }, { status: 400 });
  }
  // حارس حجم: ~6 ميغابايت بعد فكّ الترميز — يمنع إرهاق الحصّة برفعة واحدة
  if (b64.length > 8_000_000) {
    return Response.json({ error: "الصورة كبيرة جداً." }, { status: 413 });
  }

  const mime = /^data:(image\/(?:png|jpeg|webp));/.exec(image)?.[1] ?? "image/png";
  const payloadFor = (model: string) => ({
    contents: [
      {
        role: "user",
        parts: [
          { text: board ? BOARD_PROMPT : PROMPT },
          { inline_data: { mime_type: mime, data: b64 } },
        ],
      },
    ],
    generationConfig: board
      /* نسخ لا تفكير: بلا هذا يستهلك التفكير حدّ الإخراج فيُقطع النصّ */
      ? { temperature: 0, maxOutputTokens: 2048, ...thinkingFor(model, 0, "minimal") }
      : { temperature: 0, maxOutputTokens: 256 },
  });

  let lastErr = "";
  for (const model of MODELS) {
    try {
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payloadFor(model)),
        },
      );
      if (!r.ok) {
        lastErr = `${model}: ${r.status}`;
        continue; // النموذج الأخفّ قد ينجح عند الازدحام
      }
      const data = (await r.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const raw = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";

      if (board) {
        const text = raw.replace(/^```[a-z]*\n?|```\s*$/gi, "").trim();
        if (!text || text === "UNCLEAR") return Response.json({ error: "لم نقرأ كتابة في هذه الصورة." }, { status: 422 });
        return Response.json({ text });
      }

      // تنظيف دفاعي: النموذج قد يضيف أسواراً أو $ رغم التعليمات
      const latex = raw
        .replace(/```[a-z]*\n?/gi, "")
        .replace(/```/g, "")
        .replace(/^\$+|\$+$/g, "")
        .trim();

      if (!latex || latex === "UNCLEAR") {
        return Response.json({ error: "لم أتمكّن من قراءة المعادلة. جرّب تحديداً أدقّ أو خطّاً أوضح." }, { status: 422 });
      }
      return Response.json({ latex });
    } catch (e) {
      lastErr = String(e);
    }
  }

  return Response.json({ error: `تعذّر التعرّف (${lastErr})` }, { status: 502 });
}
