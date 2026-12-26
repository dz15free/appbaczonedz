"use client";

import { useEffect, useState } from "react";
import { people } from "@/lib/firebase/shared-read";

/** رتبتي بين الجميع، من فهرس الخادم: كانت تنزّل 500 حساب بصورهم (700 كيلوبايت) */
export function useLeaderboardRank(uid: string | undefined, points: number | undefined) {
  const [rank, setRank] = useState<number | null>(null);

  useEffect(() => {
    if (!uid || !points) return;
    let cancelled = false;
    people<{ rank: number }>(`rank?points=${points}`)
      .then((r) => { if (!cancelled) setRank(r.rank); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [uid, points]);

  return rank;
}
