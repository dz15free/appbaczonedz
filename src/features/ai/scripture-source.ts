import "server-only";
import { buildSource, type ScriptureSource } from "@/features/ai/scripture-guard";

/* المصحف والحديث المتحقَّق منهما — ملفّان ثابتان ببصمتهما.

   القرآن: Tanzil Quran Text (Simple, v1.1)، https://tanzil.net، منسوخ حرفياً
   مع إشعاره. قورن في 2026-12-23 بنصّ مجمّع الملك فهد (حفص v18) على 6236
   آية: لا كلمة ناقصة ولا زائدة، والفروق إملائية فقط (السماوات/السموات).
   الحديث: مقاطع من صحيح البخاري أو مسلم وردت بالحروف نفسها في كتاب ثانٍ
   على الأقلّ (الصحيح الآخر، السنن الأربعة، أو الأربعون النووية). ما اختلف
   لفظه ليس في القائمة، والتشكيل يُحذف حيث اختلفت النسخ.

   إن تغيّر حرف في الملفّ لم تطابق البصمة، فلا يُعرض منه شيء. */
const QURAN = { path: "/scripture/quran-tanzil-simple.txt", sha: "dffc2b62394c04b6e6a3893fe880513fe4ffc8855d54730fcf74ff88183a43dd" };
const HADITH = { path: "/scripture/hadith-sahihayn.json", sha: "ce59ca7c7c086d2ca242a0158358432b0a40669d70d8a67561c11da21f4386f7" };

async function readAsset(path: string): Promise<ArrayBuffer> {
  if (process.env.NODE_ENV === "development") {
    const { readFile } = await import("node:fs/promises");
    const buf = await readFile(`${process.cwd()}/public${path}`);
    return new Uint8Array(buf).buffer;
  }
  const { getCloudflareContext } = await import("@opennextjs/cloudflare");
  const assets = (getCloudflareContext().env as unknown as { ASSETS?: { fetch(url: string): Promise<Response> } }).ASSETS;
  if (!assets) throw new Error("no ASSETS binding");
  const res = await assets.fetch(`https://assets.local${path}`);
  if (!res.ok) throw new Error(`asset ${path} ${res.status}`);
  return res.arrayBuffer();
}

async function verified({ path, sha }: { path: string; sha: string }): Promise<string> {
  const buf = await readAsset(path);
  const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (digest !== sha) throw new Error(`checksum ${path}`);
  return new TextDecoder().decode(buf);
}

let source: Promise<ScriptureSource | null> | null = null;

/** المصدر الموثّق، أو null إن تعذّر: عندها يحذف الحارس كلّ نصّ منسوب */
export function scriptureSource(): Promise<ScriptureSource | null> {
  source ??= Promise.all([verified(QURAN), verified(HADITH)])
    .then(([q, h]) => buildSource(q, h))
    .catch((error) => {
      console.error("[Scripture]", String(error).slice(0, 160));
      source = null;
      return null;
    });
  return source;
}
