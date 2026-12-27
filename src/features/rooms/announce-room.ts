"use client";

import { useEffect } from "react";
import { authHeader } from "@/lib/firebase/auth-header";
import { toast } from "@/components/ui/toast";
import type { Room } from "@/features/rooms/rooms";

type Reply = { sent?: boolean; quiet?: boolean; why?: string; retryIn?: number } | null;

/** يطلب من الخادم إشعار التلاميذ. `at`: حصّة مبرمجة لهذا الوقت، وبلا `at`: مباشرة الآن */
export async function announceRoom(roomId: string, at?: number): Promise<Reply> {
  try {
    const res = await fetch("/api/rooms/announce", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await authHeader()) },
      body: JSON.stringify(at ? { roomId, at } : { roomId }),
      keepalive: true,
    });
    return res.ok ? ((await res.json()) as Reply) : null;
  } catch { return null; }
}

/** ألغى موعده: يُزال إشعار «حصّة جديدة» */
export async function cancelAnnounce(roomId: string): Promise<void> {
  try {
    await fetch("/api/rooms/announce", {
      method: "POST", headers: { "Content-Type": "application/json", ...(await authHeader()) },
      body: JSON.stringify({ roomId, cancel: true }), keepalive: true,
    });
  } catch { /* ينتهي الإشعار وحده بعد موعده بساعة */ }
}

/* الأستاذ دخل غرفته: يُعلَم التلاميذ. ثوانٍ قبلها حتى لا تُعلَن غرفة فُتحت
   بالخطأ. والخادم يمنع التكرار، ومن دخل قبل موعده يُعلَن له حين يقترب. */
const SETTLE = 8_000;
export function useAnnounceLive(room: Room | null | undefined, on: boolean) {
  const id = room?.id;
  const type = room?.type;
  useEffect(() => {
    if (!on || !id || type === "private") return;
    let timer = 0;
    let tries = 0;
    const go = async () => {
      const r = await announceRoom(id);
      if (r?.sent) toast.success("وصل التلاميذ إشعار بأنّك مباشر الآن");
      else if (r?.retryIn && r.retryIn < 3 * 3600_000 && ++tries < 6) timer = window.setTimeout(go, r.retryIn + 1000);
    };
    timer = window.setTimeout(go, SETTLE);
    return () => window.clearTimeout(timer);
  }, [id, type, on]);
}
