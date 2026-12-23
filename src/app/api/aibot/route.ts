import { NextRequest } from "next/server";
import { tooMany, verifyFirebaseIdToken } from "@/lib/firebase/server-auth";
import { KHABBASHA_SYSTEM as SYSTEM } from "@/features/ai/khabbasha-system";
import { curriculumKnowledge } from "@/features/ai/curriculum-knowledge";
import { guideDetails, platformKnowledge } from "@/features/ai/platform-knowledge";
import { mentionsScripture, sealScripture } from "@/features/ai/scripture-guard";
import { scriptureSource } from "@/features/ai/scripture-source";
import { TRACKS } from "@/lib/constants";

export const runtime = "nodejs";

const KEY = process.env.GEMINI_API_KEY;
const MODEL = "gemini-2.5-flash";
const DB = (process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || "").replace(/\/+$/, "");
const MAX_HISTORY = 12;
const MAX_INLINE_BYTES = 8 * 1024 * 1024;
const ALLOWED_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);



interface StoredMessage {
  id?: string;
  role: "user" | "assistant";
  text?: string;
  createdAt?: number;
  attachments?: StoredAttachment[];
}

interface StoredAttachment {
  id: string;
  type: "image" | "pdf" | "docx" | "file";
  fileName: string;
  mimeType: string;
  source: "inline" | "rtdb-base64" | "drive";
  driveId?: string;
}
type Part = { text?: string; inline_data?: { mime_type: string; data: string } };

interface RequestAttachment extends StoredAttachment {
  dataUrl?: string;
}

function dbUrl(path: string, idToken: string) {
  return `${DB}/${path.replace(/^\/+/, "")}.json?auth=${encodeURIComponent(idToken)}`;
}

async function dbGet<T>(path: string, idToken: string): Promise<T | null> {
  if (!DB) return null;
  const response = await fetch(dbUrl(path, idToken), { cache: "no-store" });
  if (!response.ok) return null;
  return (await response.json()) as T | null;
}

function stripDataUrl(value: string): { mimeType: string; data: string } | null {
  const match = value.match(/^data:([^;,]+)(?:;[^,]*)?,(.*)$/s);
  if (!match) return { mimeType: "image/png", data: value };
  return { mimeType: match[1], data: match[2] };
}

function validMime(mimeType: string) {
  return ALLOWED_MIMES.has(mimeType);
}

async function loadAttachmentPart(
  uid: string,
  conversationId: string,
  attachment: StoredAttachment | RequestAttachment,
  idToken: string,
  driveAccessToken: string,
  files: Record<string, unknown>,
): Promise<Part | null> {
  const sent = files[attachment.id];
  const name = String(attachment.fileName ?? "ملفّ").slice(0, 120);
  if (typeof sent === "string" && sent && !sent.startsWith("data:")) return { text: `[نصّ الملفّ «${name}»]\n${sent.slice(0, 60_000)}` };
  if (typeof sent === "string" && sent) {
    const m = /^data:([^;,]+);base64,/.exec(sent.slice(0, 200));
    if (!m || !validMime(m[1]) || sent.length > 12_000_000) return null;
    return { inline_data: { mime_type: m[1], data: sent.slice(m[0].length) } };
  }
  /* لم يُحفظ الملفّ: يكفي النموذج أن يعرف أنّه كان هنا، ولا يخترع ما فيه */
  if (attachment.source === "inline") return { text: `[مرفق سابق «${name}» لم يعد متاحاً. إن احتجتِ إليه فاطلبي من السائل أن يرفقه من جديد]` };
  if (!validMime(attachment.mimeType)) return null;
  let encoded = "";
  let mimeType = attachment.mimeType;

  if (attachment.source === "rtdb-base64") {
    if ("dataUrl" in attachment && attachment.dataUrl) {
      encoded = attachment.dataUrl;
    } else {
      encoded = (await dbGet<string>(`khabbashaAttachments/${uid}/${conversationId}/${attachment.id}/dataUrl`, idToken)) ?? "";
    }
    const parsed = stripDataUrl(encoded);
    if (!parsed) return null;
    mimeType = parsed.mimeType || mimeType;
    encoded = parsed.data;
  } else if (attachment.source === "drive" && attachment.driveId && driveAccessToken) {
    const response = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(attachment.driveId)}?alt=media`,
      { headers: { Authorization: `Bearer ${driveAccessToken}` }, cache: "no-store" },
    );
    if (!response.ok) return null;
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > MAX_INLINE_BYTES) return null;
    encoded = Buffer.from(buffer).toString("base64");
  }

  if (!encoded || encoded.length > 12_000_000) return null;
  return { inline_data: { mime_type: mimeType, data: encoded } };
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function POST(req: NextRequest) {
  if (!KEY) return Response.json({ error: "AiBot غير مُعدّ حالياً." }, { status: 500 });

  let body: {
    idToken?: string;
    conversationId?: string;
    currentMessageId?: string;
    text?: string;
    track?: string;
    library?: { title: string; subject: string; chapter?: string; uploaderName?: string }[];
    attachments?: RequestAttachment[];
    driveAccessToken?: string;
    files?: Record<string, unknown>;
  };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "تعذّر فهم الطلب." }, { status: 400 });
  }

  const uid = await verifyFirebaseIdToken(typeof body.idToken === "string" ? body.idToken : "");
  if (!uid) return Response.json({ error: "انتهت جلسة الدخول. أعد تسجيل الدخول." }, { status: 401 });
  if (tooMany(`ai:${uid}`, 60, 10 * 60_000)) {
    return Response.json({ error: "أسئلة كثيرة في وقت قصير. انتظر بضع دقائق ثمّ أكمل." }, { status: 429 });
  }

  const conversationId = typeof body.conversationId === "string" ? body.conversationId.slice(0, 120) : "";
  const text = typeof body.text === "string" ? body.text.trim().slice(0, 20_000) : "";
  if (!conversationId || (!text && !body.attachments?.length)) {
    return Response.json({ error: "اكتب رسالة أو أرفق ملفاً أولاً." }, { status: 400 });
  }

  const conversation = await dbGet<Record<string, unknown>>(`khabbashaConversations/${uid}/${conversationId}`, body.idToken!);
  if (!conversation) return Response.json({ error: "هذه المحادثة غير متاحة." }, { status: 403 });

  const stored = await dbGet<Record<string, StoredMessage>>(`khabbashaMessages/${uid}/${conversationId}`, body.idToken!);
  const storedMessages = Object.entries(stored ?? {})
    .map(([id, item]) => ({ id, ...item }))
    .filter((item) => item.role === "user" || item.role === "assistant")
    // رسائل العطل («⚠️ انتهت جلسة…») حُفظت كأنّها ردّ: لا يقرؤها النموذج
    .filter((item) => !(item.role === "assistant" && /^(⚠️|⏳|تعذّر)/.test(item.text ?? "")))
    .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
  const history = storedMessages.filter((item) => item.id !== body.currentMessageId).slice(-(MAX_HISTORY - 1));
  const requestAttachments = Array.isArray(body.attachments) ? body.attachments.slice(0, 4) : [];
  const currentStored = storedMessages.find((item) => item.id === body.currentMessageId);
  const currentAttachments = requestAttachments.length ? requestAttachments : (currentStored?.attachments ?? []);
  const files = body.files && typeof body.files === "object" ? body.files : {};
  const driveAccessToken = typeof body.driveAccessToken === "string" ? body.driveAccessToken : "";

  const library = Array.isArray(body.library) ? body.library.slice(0, 80) : [];
  const libraryText = library.length
    ? `\n\nمكتبة الموقع الحالية (الملخّصات والملفّات المنشورة):\n${library.map((e) => `- "${e.title}" | المادة: ${e.subject}${e.chapter ? ` | الفصل: ${e.chapter}` : ""}${e.uploaderName ? ` | الناشر: ${e.uploaderName}` : ""}`).join("\n")}\n\nعند طلب التلميذ أفضل ملخّص أو مصدر، اقترحي من هذه القائمة فقط حسب المادة/الشعبة المطلوبة، واذكري العناوين بدقّة. لا تختلقي ملخّصات غير موجودة في القائمة.`
    : "";

  // الشعبة والصفة من الحساب نفسه: تطبيق قديم قد لا يرسلهما
  const [role, trackId] = await Promise.all([
    dbGet<string>(`users/${uid}/role`, body.idToken!).catch(() => null),
    dbGet<string>(`users/${uid}/track`, body.idToken!).catch(() => null),
  ]);
  const track = TRACKS.find((t) => t.id === trackId)?.name ?? (typeof body.track === "string" ? body.track.slice(0, 60) : "");
  // سؤال قصير («والدرس الثاني؟») يُفهم مع ما قبله
  const topic = [...history.filter((m) => m.role === "user").slice(-2).map((m) => m.text ?? ""), text].join(" ").slice(-1500);
  const details = guideDetails(text);
  /* الثابت أوّلاً ثمّ المتغيّر: ما يتكرّر في صدر الطلب يخصم ثمنه Gemini. */
  const systemText = [
    SYSTEM,
    `═══ المنصّة ═══\n${platformKnowledge()}`,
    `═══ المنهاج ═══\n${curriculumKnowledge(track, topic)}`,
    details && `═══ من دليل المنصّة، الأقرب إلى السؤال ═══\n${details}`,
    role === "teacher" ? `السائل أستاذ في المنصّة${track ? `، شعبته المختارة: ${track}` : ""}. خاطبيه بصفته أستاذاً.`
      : track ? `شعبة التلميذ الحالية: ${track}` : "شعبة السائل غير معروفة.",
    libraryText.trim(),
  ].filter(Boolean).join("\n\n");

  const contents: { role: "user" | "model"; parts: Part[] }[] = [];
  for (const message of history) {
    const parts: Part[] = [];
    if (message.text?.trim()) parts.push({ text: message.text });
    for (const attachment of message.attachments ?? []) {
      const part = await loadAttachmentPart(uid, conversationId, attachment, body.idToken!, driveAccessToken, files);
      if (part) parts.push(part);
    }
    if (parts.length) contents.push({ role: message.role === "assistant" ? "model" : "user", parts });
  }

  const currentParts: Part[] = [];
  if (text) currentParts.push({ text });
  for (const attachment of currentAttachments) {
    const part = await loadAttachmentPart(uid, conversationId, attachment, body.idToken!, driveAccessToken, files);
    if (part) currentParts.push(part);
  }
  if (currentParts.length) contents.push({ role: "user", parts: currentParts });
  if (!contents.length) return Response.json({ error: "لا توجد رسالة قابلة للتحليل." }, { status: 400 });

  const requestBody = (model: string) => JSON.stringify({
    system_instruction: { parts: [{ text: systemText }] },
    contents,
    generationConfig: {
      temperature: 0.4,
      maxOutputTokens: 4096,
      ...(model.startsWith("gemini-2.5") ? { thinkingConfig: { thinkingBudget: 512 } } : {}),
    },
  });

  async function callGemini(model: string) {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": KEY! },
      body: requestBody(model),
    });
    const data: any = await response.json();
    return { response, data };
  }

  try {
    let lastErr = "";
    for (const model of [MODEL, "gemini-2.5-flash-lite", "gemini-2.0-flash"]) {
      const { response, data } = await callGemini(model);
      if (response.ok) {
        const reply = data?.candidates?.[0]?.content?.parts?.filter((p: any) => !p.thought).map((p: any) => p.text).filter(Boolean).join("") ?? "";
        if (reply.trim()) return Response.json({ text: sealScripture(reply, mentionsScripture(reply) ? await scriptureSource() : null) });
        const reason = data?.candidates?.[0]?.finishReason;
        if (reason === "SAFETY" || reason === "RECITATION") {
          return Response.json({ text: "عذراً، لا أستطيع الإجابة عن هذا الطلب. جرّب سؤالاً آخر متعلّقاً بدراستك 📚" });
        }
        lastErr = "empty";
      } else {
        const raw = String(data?.error?.message ?? "").toLowerCase();
        lastErr = response.status === 429 ? "quota" : raw || "transient";
        const transient = response.status === 429 || response.status === 503 || /quota|rate limit|overload|demand|unavailable/.test(raw);
        console.error("[AiBot] Gemini error:", model, response.status, raw.slice(0, 120));
        if (!transient) break;
      }
      await new Promise((resolve) => setTimeout(resolve, 600));
    }
    return Response.json({ text: lastErr === "quota" ? "⏳ الخباشة مشغولة بطلبات كثيرة الآن. انتظر دقيقة وأعد المحاولة!" : "⏳ خدمة الخباشة مزدحمة لحظياً. حاول مجدداً بعد ثوانٍ قليلة 🙏" });
  } catch (error) {
    console.error("[AiBot] fetch error:", error);
    return Response.json({ text: "تعذّر الاتصال بالخباشة الآن. تحقّق من اتصالك وأعد المحاولة 🙏" });
  }
}
