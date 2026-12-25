"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { get, onValue, ref, remove, set } from "firebase/database";
import { isFirebaseConfigured, rtdb } from "@/lib/firebase/config";
import { isAppMode } from "@/lib/app-mode";
import { Icon } from "@/components/ui/icon";
import { toast } from "@/components/ui/toast";
import { checkAccess, type PaidItemType } from "@/features/paid/paid-access";
import { sellPath } from "@/features/paid/item-link";

/* ════════════════════════════════════════════════════════════
   «قائمتي» — ما أعجب التلميذ في التطبيق وينتظره في الموقع

   لا شراء في تطبيق Android. فمن وجد غرفة هناك يحفظها، ويجدها أوّل ما
   يفتح الموقع بحسابه نفسه، بلا بحث جديد. تختفي وحدها حين تُفتح له.
════════════════════════════════════════════════════════════ */

interface SavedItem { type: PaidItemType; id: string; title: string; at: number; /** افتحه وحده في أوّل دخول إلى الموقع */ open?: boolean }

/* داخل `studyProgress`: عقدة يكتبها صاحبها وحده، وتُحذف مع حسابه */
const itemRef = (uid: string, type: PaidItemType, id: string) => ref(rtdb, `studyProgress/${uid}/wishlist/${type}_${id}`);

const row = (type: PaidItemType, id: string, title: string): SavedItem => ({ type, id, title: title.slice(0, 120), at: Date.now() });

/** قرأ «كيف أدخل؟» في التطبيق: نحفظ العنصر ليُفتح له وحده حين يدخل الموقع */
export async function openOnSite(uid: string, type: PaidItemType, id: string, title: string): Promise<boolean> {
  if (!isFirebaseConfigured || !uid) return false;
  try { await set(itemRef(uid, type, id), { ...row(type, id, title), open: true }); return true; } catch { return false; }
}

const OPEN_FOR = 7 * 864e5;

/** في رئيسية الموقع: ينتقل مرّة واحدة إلى ما طلبه التلميذ من التطبيق */
export function OpenFromApp({ uid }: { uid: string }) {
  const router = useRouter();
  useEffect(() => {
    if (!isFirebaseConfigured || isAppMode()) return;
    let alive = true;
    get(ref(rtdb, `studyProgress/${uid}/wishlist`)).then(async (s) => {
      const asked = Object.values((s.val() as Record<string, SavedItem> | null) ?? {}).filter((x) => x.open).sort((a, b) => b.at - a.at);
      if (!alive || !asked.length) return;
      /* العلامة تُمحى قبل الانتقال، وإلّا أعاده زرّ الرجوع إلى الصفحة نفسها بلا نهاية */
      await Promise.all(asked.map((x) => remove(ref(rtdb, `studyProgress/${uid}/wishlist/${x.type}_${x.id}/open`))));
      if (alive && Date.now() - asked[0].at < OPEN_FOR) router.push(sellPath(asked[0].type, asked[0].id));
    }).catch(() => {});
    return () => { alive = false; };
  }, [uid, router]);
  return null;
}

export function SaveForLater({ uid, itemType, itemId, title }: { uid: string; itemType: PaidItemType; itemId: string; title: string }) {
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!isFirebaseConfigured || !uid) return;
    return onValue(itemRef(uid, itemType, itemId), (s) => setSaved(s.exists()), () => {});
  }, [uid, itemType, itemId]);

  async function flip() {
    if (busy || !uid) return;
    setBusy(true);
    try {
      if (saved) await remove(itemRef(uid, itemType, itemId));
      else await set(itemRef(uid, itemType, itemId), row(itemType, itemId, title));
    } catch { toast.error("تعذّر الحفظ. تأكّد من الإنترنت وأعد المحاولة."); }
    setBusy(false);
  }
  return (
    <button type="button" className="bz-buy-alt" data-saved={saved || undefined} aria-pressed={saved} disabled={busy} onClick={() => void flip()}>
      {saved && <Icon name="check" size={17} />}{saved ? "محفوظ في قائمتي" : "احفظ في قائمتي"}
    </button>
  );
}

/** في رئيسية الموقع وحده: داخل التطبيق لا يُعرض */
export function SavedList({ uid }: { uid: string }) {
  const [items, setItems] = useState<SavedItem[]>([]);
  useEffect(() => {
    if (!isFirebaseConfigured) return;
    let alive = true;
    const off = onValue(ref(rtdb, `studyProgress/${uid}/wishlist`), async (s) => {
      const all = Object.values((s.val() as Record<string, SavedItem> | null) ?? {}).sort((a, b) => b.at - a.at);
      const has = await Promise.all(all.map((x) => checkAccess(uid, x.type, x.id)));
      all.forEach((x, i) => { if (has[i]) void remove(itemRef(uid, x.type, x.id)).catch(() => {}); });
      if (alive) setItems(all.filter((_, i) => !has[i]));
    }, () => {});
    return () => { alive = false; off(); };
  }, [uid]);
  if (!items.length) return null;
  return (
    <section data-buy-hide className="bz-saved" aria-labelledby={`saved-${uid}`}>
      <h2 id={`saved-${uid}`}>قائمتي</h2>
      <ul>
        {items.slice(0, 5).map((x) => (
          <li key={`${x.type}_${x.id}`}>
            <Link href={sellPath(x.type, x.id)}><Icon name="lock" size={17} /><b><bdi>{x.title}</bdi></b><span>أكمل</span></Link>
            <button type="button" aria-label={`احذف ${x.title} من قائمتي`} onClick={() => void remove(itemRef(uid, x.type, x.id)).catch(() => toast.error("تعذّر الحذف."))}><Icon name="close" size={16} /></button>
          </li>
        ))}
      </ul>
    </section>
  );
}
