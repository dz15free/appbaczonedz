/* نداء Gemini للخبّاشة، نموذجاً بعد نموذج حتى يجيب أحدها.

   🐛 مساء 30 ديسمبر 2026: الأوّل مزدحم (503)، والثاني بلغ حصّته (429)،
   والثالث gemini-2.0-flash أوقفته Google منذ يونيو (404) — فلا جواب.
   لكلّ نموذج حصّته، فالاحتياط ينفع ما دام حيّاً: راجع القائمة عند كلّ إيقاف
   (ai.google.dev/gemini-api/docs/deprecations).
   gemini-2.5-flash تحوّله Google وحدها إلى gemini-3.5-flash-lite. */
export const GEMINI_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.8-flash",
];

/** جيل 2.5 يأخذ ميزانية تفكير بالرموز، وجيل 3 يأخذ مستوى. لا يجتمعان. */
export function thinkingFor(model: string, budget: number, level: "minimal" | "low" = "low") {
  return model.startsWith("gemini-2.5")
    ? { thinkingConfig: { thinkingBudget: budget } }
    : { thinkingConfig: { thinkingLevel: level } };
}

export interface GeminiAnswer {
  text: string;
  /** سبب توقّف آخر نموذج ردّ بلا نصّ (SAFETY مثلاً) */
  finishReason?: string;
  /** آخر رفض كان لبلوغ الحصّة */
  quota?: boolean;
}

export async function askGemini(
  key: string,
  bodyFor: (model: string) => unknown,
  tag: string,
  models: string[] = GEMINI_MODELS,
): Promise<GeminiAnswer> {
  let last: GeminiAnswer = { text: "" };
  for (const [i, model] of models.entries()) {
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify(bodyFor(model)),
      });
      const data = (await response.json().catch(() => null)) as {
        candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
        error?: { message?: string };
      } | null;
      if (response.ok) {
        const first = data?.candidates?.[0];
        const text = (first?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("").trim();
        if (text) return { text };
        last = { text: "", finishReason: first?.finishReason };
        if (last.finishReason === "SAFETY" || last.finishReason === "RECITATION") return last;
        console.error(`[${tag}] Gemini empty:`, model, last.finishReason ?? "");
      } else {
        last = { text: "", quota: response.status === 429 };
        console.error(`[${tag}] Gemini error:`, model, response.status, String(data?.error?.message ?? "").toLowerCase().slice(0, 120));
        // المفتاح نفسه مرفوض: لا نموذج سيقبله
        if (response.status === 401 || response.status === 403) return last;
      }
    } catch (error) {
      last = { text: "" };
      console.error(`[${tag}] Gemini fetch:`, model, String(error).slice(0, 120));
    }
    if (i < models.length - 1) await new Promise((r) => setTimeout(r, 400));
  }
  return last;
}
