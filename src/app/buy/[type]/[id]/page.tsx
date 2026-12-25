import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { AppShell } from "@/components/app-shell";
import { Icon } from "@/components/ui/icon";
import { OG_DEFAULT } from "@/lib/seo";
import { absUrl } from "@/lib/site-url";
import { dbGet } from "@/lib/firebase/server-db";
import { isPaidType, readPaidItem } from "@/features/paid/item-server";
import { sellPath } from "@/features/paid/item-link";
import { BuyBox } from "@/features/paid/buy-box";

/* ════════════════════════════════════════════════════════════
   صفحة البيع: الرابط الذي ينشره الأستاذ خارج المنصّة

   يقرأ من لا حساب له ما سيشتريه وثمنه قبل أن يسجّل، ثمّ يدفع هنا.
   المسار ليس من مسارات التطبيق عمداً: من عنده التطبيق تبقى معه في
   المتصفّح، حيث يستطيع الدفع.
════════════════════════════════════════════════════════════ */

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ type: string; id: string }> };

const load = cache(async (type: string, id: string) => {
  if (!isPaidType(type)) return null;
  const item = await readPaidItem(type, id).catch(() => null);
  if (!item) return null;
  const [about, points] = type === "course" ? [null, null] : await Promise.all([
    dbGet<string>(`paidPreview/${type}/${id}/about`).catch(() => null),
    dbGet<Record<string, string>>(`paidPreview/${type}/${id}/points`).catch(() => null),
  ]);
  return { ...item, type, about: about || item.about, points: Object.values(points ?? {}).filter((p) => typeof p === "string") };
});

const KIND = { room: "غرفة مراجعة", library: "ملخّص", course: "دورة" } as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { type, id } = await params;
  const x = await load(type, id);
  if (!x) return { title: "غير متاح", robots: { index: false } };
  const title = `${x.title} — ${KIND[x.type]}`;
  const description = (x.about || `${KIND[x.type]} مع ${x.ownerName} على BacZone.`).slice(0, 160);
  return {
    title, description, robots: { index: false, follow: true }, alternates: { canonical: sellPath(x.type, id) },
    openGraph: { images: OG_DEFAULT, type: "website", locale: "ar_DZ", url: absUrl(sellPath(x.type, id)), title, description, siteName: "BacZone" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function BuyPage({ params }: Props) {
  const { type, id } = await params;
  const x = await load(type, id);
  if (!x) notFound();
  return (
    <AppShell>
      <main className="bz-sell" dir="rtl">
        <div className="bz-gate-grid">
          <div className="bz-gate-main">
            <header>
              <span className="bz-gate-tag"><Icon name="lock" size={13} />{KIND[x.type]}</span>
              <h1><bdi>{x.title}</bdi></h1>
            </header>
            <div className="bz-brief">
              {x.ownerName && <p className="bz-sell-by">مع <Link href={`/u/${x.ownerId}`}><bdi>{x.ownerName}</bdi></Link></p>}
              {x.about
                ? <section><h3>نبذة</h3><p className="bz-brief-about" dir="auto">{x.about}</p></section>
                : <p className="bz-brief-none">لم يكتب الأستاذ نبذة بعد. اسأله من ملفّه الشخصي قبل أن تدفع.</p>}
              {x.points.length > 0 && (
                <section>
                  <h3>ماذا ستستفيد</h3>
                  <ul className="bz-brief-points">{x.points.map((p, i) => <li key={i}><Icon name="check" size={15} /><span dir="auto">{p}</span></li>)}</ul>
                </section>
              )}
            </div>
          </div>
          <aside className="bz-gate-buy">
            <p data-buy-hide className="bz-gate-price">{x.price.toLocaleString("en-US")} <small>دج</small></p>
            <BuyBox type={x.type} id={id} title={x.title} price={x.price} />
          </aside>
        </div>
      </main>
    </AppShell>
  );
}
