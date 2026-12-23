"use client";

import { useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faThumbtack } from "@fortawesome/free-solid-svg-icons";
import { toast, errorText } from "@/components/ui/toast";
import type { Post } from "@/features/community/social";
import { listenPin, pinPost, unpinPost, setProfilePin } from "@/features/community/pinned";

/* ════════════════════════════════════════════════════════════
   أزرار التثبيت — نفسها في المجتمع، وصفحة المنشور، والملفّ الشخصي،
   ولوحة الإدارة. كان الزرّ في قائمة المجتمع وحدها، فمن فتح منشوره
   من ملفّه لا يجده.

   • «تثبيت للجميع» — الإدارة، لأيّ منشور عامّ (تلميذ، أستاذ، إدارة).
     يظهر في الموقع والتطبيق معاً.
   • «تثبيت في ملفّي» — صاحب المنشور، أعلى ملفّه وحده.
   ════════════════════════════════════════════════════════════ */

export interface PinAction {
  key: "all" | "mine";
  label: string;
  on: boolean;
  run: () => void;
}

type Pinnable = Pick<Post, "id" | "authorId" | "visibility" | "pinnedAt">;

export function usePinActions(myUid: string, isAdmin: boolean, globalPinId: string | undefined) {
  return (p: Pinnable): PinAction[] => {
    const out: PinAction[] = [];
    const attempt = async (job: () => Promise<void>, done: string) => {
      try {
        await job();
        toast.success(done);
      } catch (err) {
        toast.error(errorText(err, "تعذّر تغيير التثبيت. تحقّق من اتصالك."));
      }
    };
    /* المثبَّت للجميع يراه الجميع: لا يُعرض الزرّ على منشور خاصّ أو للأصدقاء */
    if (isAdmin && (p.visibility ?? "public") === "public") {
      const on = globalPinId === p.id;
      out.push({
        key: "all",
        on,
        label: on ? "إلغاء التثبيت للجميع" : "تثبيت للجميع",
        run: () => void (on
          ? attempt(unpinPost, "أُلغي التثبيت للجميع.")
          : attempt(() => pinPost(p.id, myUid), "ثُبّت أعلى المجتمع والرئيسية، في الموقع والتطبيق.")),
      });
    }
    if (p.authorId === myUid) {
      const on = !!p.pinnedAt;
      out.push({
        key: "mine",
        on,
        label: on ? "إلغاء التثبيت من ملفّي" : "تثبيت في ملفّي",
        run: () => void attempt(
          () => setProfilePin(p.id, myUid, !on),
          on ? "أُلغي التثبيت من ملفّك." : "ثُبّت أعلى ملفّك الشخصي.",
        ),
      });
    }
    return out;
  };
}

/** معرّف المنشور المثبَّت للجميع — يُستمع إليه للإدارة وحدها */
function useGlobalPinId(enabled: boolean) {
  const [id, setId] = useState<string | undefined>();
  useEffect(() => {
    if (!enabled) return;
    return listenPin((pin) => setId(pin?.id));
  }, [enabled]);
  return id;
}

/** الأزرار ظاهرة بأسمائها. لا تعرض شيئاً لمن لا يملك تثبيت المنشور. */
export function PostPins({ post, myUid, isAdmin, className = "" }: {
  post: Pinnable; myUid: string; isAdmin: boolean; className?: string;
}) {
  const actions = usePinActions(myUid, isAdmin, useGlobalPinId(isAdmin))(post);
  if (!actions.length) return null;
  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {actions.map((a) => (
        <button
          key={a.key}
          type="button"
          onClick={a.run}
          aria-pressed={a.on}
          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition ${
            a.on
              ? "border-primary/40 bg-primary/10 text-primary"
              : "border-border text-text-muted hover:border-primary/40 hover:text-primary"
          }`}
        >
          <FontAwesomeIcon icon={faThumbtack} className="h-3 w-3 -rotate-45" aria-hidden="true" />
          {a.label}
        </button>
      ))}
    </div>
  );
}

export function ProfilePinTag() {
  return (
    <div className="bz-pinned-tag mb-2 flex items-center gap-1.5 text-[11.5px] font-extrabold">
      <FontAwesomeIcon icon={faThumbtack} className="h-3 w-3 -rotate-45" aria-hidden="true" />
      منشور مثبَّت
    </div>
  );
}
