"use client";

import { useEffect, useState } from "react";
import { get, ref, onValue } from "firebase/database";
import { auth, rtdb } from "@/lib/firebase/config";
import { people } from "@/lib/firebase/shared-read";
import { UserAvatar } from "@/components/ui/user-avatar";

/**
 * أفاتار يقرأ صورة المستخدم الحيّة من ملفه الشخصي عبر uid.
 * يعرض الصورة إن وُجدت، وإلا الحرف الأول من الاسم.
 * مع ذاكرة مؤقتة لتجنّب الجلب المتكرّر.
 */

const avatarCache = new Map<string, string | null>();
const pending = new Map<string, Promise<string | null>>();

/* صور الآخرين من الخادم (تُحفظ عنده وفي المتصفّح يوماً): كانت كلّ صورة
   تُنزَّل من القاعدة مع كلّ فتح للصفحة. وإن تعذّر الخادم فمن القاعدة. */
function loadAvatar(uid: string): Promise<string | null> {
  const run = pending.get(uid) ?? people<{ url: string }>(`avatar?uid=${encodeURIComponent(uid)}`)
    .then((r) => r.url || null)
    .catch(async () => ((await get(ref(rtdb, `users/${uid}/avatarUrl`))).val() as string) ?? null)
    .then((url) => { avatarCache.set(uid, url); return url; })
    .finally(() => { pending.delete(uid); });
  pending.set(uid, run);
  return run;
}

export function LiveAvatar({
  uid, name, size = "md", className = "",
}: {
  uid?: string;
  name: string;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    uid ? (avatarCache.get(uid) ?? null) : null
  );

  useEffect(() => {
    if (!uid) return;
    const cached = avatarCache.get(uid);
    if (cached !== undefined) setAvatarUrl(cached);
    if (uid !== auth?.currentUser?.uid) {
      if (cached !== undefined) return;
      let alive = true;
      setAvatarUrl(null);
      loadAvatar(uid).then((url) => { if (alive) setAvatarUrl(url); }).catch(() => {});
      return () => { alive = false; };
    }
    // صورتي مباشرة: تتغيّر أمامي حين أبدّلها، وملفّي مقروء أصلاً
    const unsub = onValue(ref(rtdb, `users/${uid}/avatarUrl`), (snap) => {
      const url = (snap.val() as string) ?? null;
      avatarCache.set(uid, url);
      setAvatarUrl(url);
    });
    return () => { if (typeof unsub === "function") unsub(); };
  }, [uid]);

  return <UserAvatar name={name} avatarUrl={avatarUrl} size={size} className={className} />;
}
