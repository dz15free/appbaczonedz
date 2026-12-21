import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { verifyFirebaseIdToken } from "@/lib/firebase/server-auth";
import { dbGet, dbUpdate, isServerDbReady } from "@/lib/firebase/server-db";
import { submitIndexNow } from "@/lib/indexnow";
import { SITE_URL } from "@/lib/site-url";
import { SLUG_RE, SUBJECT_LABELS, autoSlug, isPublishable, type LibraryRow, type LibrarySeoRow } from "@/features/library/library-seo";

/* ════════════════════════════════════════════════════════════
   نشر صفحات المكتبة العامّة — للأدمن وحده

   POST { idToken, action: "notify", id }         ← بعد إضافة/تعديل مصدر مجّاني (أستاذ أو أدمن)
   POST { idToken, action: "get", id }            ← سجلّ SEO لمصدر واحد
   POST { idToken, action: "save", items: [...] } ← حفظ/نشر/إخفاء (حتى 50)

   كلّ عنصر: { id (أو fileUrl للمطابقة برابط الملفّ), slug, seoTitle, h1, description, body, contents?,
   source?, streams?, keywords?, published, libraryTitle? }
   `libraryTitle` و`librarySubject` (اختياريان) يُصحّحان عنوان المصدر
   ومادّته في المكتبة نفسها (مادّة من قائمة المواد المعروفة فقط).

   الحارس هنا لا في الواجهة: التحقّق من رمز الدخول، ثمّ من الدور في
   قاعدة البيانات، ثمّ من المصدر (موجود، مجّاني، له رابط)، ثمّ من تفرّد
   الرابط. والكتابة بسرّ الخادم في `librarySeo` التي لا يصلها العميل.
   ════════════════════════════════════════════════════════════ */

export const runtime = "nodejs";

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

type Item = {
  id?: string; fileUrl?: string; slug?: string; seoTitle?: string; h1?: string; description?: string; body?: string;
  contents?: unknown; source?: string; streams?: unknown; keywords?: unknown; published?: boolean; libraryTitle?: string; librarySubject?: string;
};

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const strList = (v: unknown, maxItems: number, maxLen: number) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()).slice(0, maxItems).map((x) => x.trim().slice(0, maxLen)) : [];

async function callerRole(idToken: unknown): Promise<{ uid: string; role: string } | null> {
  const uid = await verifyFirebaseIdToken(typeof idToken === "string" ? idToken : "");
  if (!uid) return null;
  const role = await dbGet<string>(`users/${uid}/role`).catch(() => null);
  return { uid, role: typeof role === "string" ? role : "" };
}

function refreshPages(slugs: Iterable<string>) {
  try { revalidateTag("library-seo"); } catch { /* */ }
  for (const p of ["/resources", "/sitemap.xml", ...[...slugs].map((s) => `/resources/${s}`)]) {
    try { revalidatePath(p); } catch { /* المسار قد لا يكون مبنياً بعد */ }
  }
}

export async function POST(req: Request) {
  if (!isServerDbReady()) return NextResponse.json({ ok: false, error: "الخادم غير مهيّأ." }, { status: 503 });

  let body: { idToken?: string; action?: string; id?: string; items?: Item[] };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "طلب غير صالح." }, { status: 400 }); }

  const caller = await callerRole(body.idToken);
  if (!caller) return NextResponse.json({ ok: false, error: "لا تملك صلاحية هذا الإجراء." }, { status: 403 });
  const uid = caller.uid;

  /* إشعار بعد الإضافة أو التعديل: لصاحب المصدر (أستاذ) أو للأدمن.
     لا يكتب شيئاً — يُحدّث الصفحات ويُبلغ IndexNow عن صفحة المصدر إن
     كان مجّانياً ولم يُخفه الأدمن. */
  if (body.action === "notify") {
    const id = str(body.id, 64);
    if (!ID_RE.test(id)) return NextResponse.json({ ok: false, error: "معرّف غير صالح." }, { status: 400 });
    const [row, seo] = await Promise.all([
      dbGet<LibraryRow>(`library/${id}`).catch(() => null),
      dbGet<LibrarySeoRow>(`librarySeo/${id}`).catch(() => null),
    ]);
    const allowed = caller.role === "admin" || (caller.role === "teacher" && row?.uploaderId === uid);
    if (!allowed) return NextResponse.json({ ok: false, error: "لا تملك صلاحية هذا الإجراء." }, { status: 403 });
    const slug = seo?.published && seo.slug ? seo.slug : autoSlug(id, row?.subject);
    refreshPages([slug, autoSlug(id, row?.subject)]);
    if (!isPublishable(row) || seo?.published === false) return NextResponse.json({ ok: true, indexed: false });
    const url = `${SITE_URL}/resources/${slug}`;
    const indexnow = await submitIndexNow([url, `${SITE_URL}/resources`]).catch(() => null);
    return NextResponse.json({ ok: true, url, indexnow });
  }

  if (caller.role !== "admin") return NextResponse.json({ ok: false, error: "لا تملك صلاحية هذا الإجراء." }, { status: 403 });

  if (body.action === "get") {
    const id = str(body.id, 64);
    if (!ID_RE.test(id)) return NextResponse.json({ ok: false, error: "معرّف غير صالح." }, { status: 400 });
    const seo = await dbGet<LibrarySeoRow>(`librarySeo/${id}`).catch(() => null);
    return NextResponse.json({ ok: true, seo });
  }

  if (body.action !== "save" || !Array.isArray(body.items) || !body.items.length || body.items.length > 50) {
    return NextResponse.json({ ok: false, error: "طلب غير صالح." }, { status: 400 });
  }

  const [allSeo, lib] = await Promise.all([
    dbGet<Record<string, LibrarySeoRow>>("librarySeo").catch(() => null),
    dbGet<Record<string, LibraryRow>>("library").catch(() => null),
  ]);
  const slugOwner = new Map(Object.entries(allSeo ?? {}).map(([id, s]) => [s?.slug, id]));
  const now = Date.now();
  const results: { id: string; ok: boolean; error?: string; url?: string }[] = [];
  const updates: Record<string, unknown> = {};
  const changedSlugs = new Set<string>();
  const publishedUrls: string[] = [];

  /* المطابقة برابط الملفّ تُقبل فقط حين يكون الرابط لمصدر واحد */
  const byUrl = new Map<string, string | null>();
  for (const [lid, r] of Object.entries(lib ?? {})) {
    const u = (r?.fileUrl || "").trim();
    if (u) byUrl.set(u, byUrl.has(u) ? null : lid);
  }

  for (const it of body.items) {
    const id = str(it.id, 64) || byUrl.get(str(it.fileUrl, 500)) || "";
    const fail = (error: string) => results.push({ id, ok: false, error });
    if (!ID_RE.test(id)) { fail("معرّف غير صالح."); continue; }
    const row = lib?.[id];
    if (!row) { fail("المصدر غير موجود في المكتبة."); continue; }
    const published = it.published === true;
    if (published && !isPublishable(row)) { fail("المصدر مدفوع أو بلا رابط — لا يُنشر صفحةً عامّة."); continue; }

    // بلا رابط مكتوب: الرابط التلقائي (يكفي لإخفاء صفحة مولَّدة دون كتابة شيء)
    const slug = str(it.slug, 90).toLowerCase() || autoSlug(id, row.subject);
    const seoTitle = str(it.seoTitle, 90);
    const h1 = str(it.h1, 160) || seoTitle;
    const description = str(it.description, 200);
    const text = str(it.body, 6000);
    if (!SLUG_RE.test(slug)) { fail("الرابط (slug) يقبل حروفاً لاتينية صغيرة وأرقاماً وشرطات فقط."); continue; }
    const owner = slugOwner.get(slug);
    if (owner && owner !== id) { fail(`الرابط «${slug}» مستعمل لمصدر آخر.`); continue; }
    if (published && (seoTitle.length < 15 || description.length < 50 || text.length < 150)) {
      fail("للنشر: عنوان 15 حرفاً على الأقلّ، ووصف 50، ونصّ 150 — الصفحة الفقيرة لا تُفهرَس."); continue;
    }

    const prev = allSeo?.[id];
    if (prev?.slug && prev.slug !== slug) changedSlugs.add(prev.slug);
    slugOwner.set(slug, id);
    const rec: LibrarySeoRow = {
      slug, seoTitle, h1, description, body: text,
      contents: strList(it.contents, 60, 200),
      source: str(it.source, 200),
      streams: strList(it.streams, 8, 60),
      keywords: strList(it.keywords, 12, 80),
      published,
      publishedAt: prev?.publishedAt ?? (published ? now : undefined),
      updatedAt: now,
      approvedBy: uid,
    };
    updates[`librarySeo/${id}`] = JSON.parse(JSON.stringify(rec));
    const libraryTitle = str(it.libraryTitle, 200);
    if (libraryTitle) {
      updates[`library/${id}/title`] = libraryTitle;
      updates[`library/${id}/updatedAt`] = now;
    }
    const librarySubject = str(it.librarySubject, 40);
    if (librarySubject && librarySubject in SUBJECT_LABELS && librarySubject !== row.subject) {
      updates[`library/${id}/subject`] = librarySubject;
      updates[`library/${id}/updatedAt`] = now;
    }
    changedSlugs.add(slug);
    changedSlugs.add(autoSlug(id, row.subject));
    const url = `${SITE_URL}/resources/${slug}`;
    if (published) publishedUrls.push(url);
    results.push({ id, ok: true, url });
  }

  if (Object.keys(updates).length) {
    try { await dbUpdate("", updates); } catch {
      return NextResponse.json({ ok: false, error: "تعذّر الحفظ في قاعدة البيانات." }, { status: 502 });
    }
    refreshPages(changedSlugs);
  }

  const indexnow = publishedUrls.length
    ? await submitIndexNow([...publishedUrls, `${SITE_URL}/resources`]).catch(() => null)
    : null;
  return NextResponse.json({ ok: results.every((r) => r.ok), results, indexnow });
}
