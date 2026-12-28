"use client";

import { useEffect, useRef, useState } from "react";
import { onValue, ref } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import { Glyph } from "@/features/rooms/qism/glyph";

/* انقطاع الاتّصال كان صامتاً: الأستاذ يشرح ولا يراه أحد، والتلميذ يظنّ أنّ
   الأستاذ توقّف. يُعلن بعد ثانيتين ونصف (الوميض القصير لا يعني شيئاً). */
export function NetLine({ isOwner }: { isOwner: boolean }) {
  const [state, setState] = useState<"ok" | "lost" | "back">("ok");
  const was = useRef(false);
  useEffect(() => {
    let t: number | undefined;
    const off = onValue(ref(rtdb, ".info/connected"), (s) => {
      window.clearTimeout(t);
      if (s.val() === true) {
        was.current = true;
        setState((x) => (x === "lost" ? "back" : x));
        t = window.setTimeout(() => setState("ok"), 2600);
      } else if (was.current) t = window.setTimeout(() => setState("lost"), 2500);
    });
    return () => { window.clearTimeout(t); if (typeof off === "function") off(); };
  }, []);
  if (state === "ok") return null;
  return (
    <div className="q-net" data-s={state} role="status">
      <Glyph name={state === "lost" ? "wifi" : "check"} size={19} />
      {state === "back" ? "عاد الاتّصال" : <span><strong>انقطع الاتّصال.</strong> {isOwner ? "نعيد الوصل، وما تكتبه يصل بعد العودة." : "نعيد الوصل. لا تغلق الصفحة."}</span>}
    </div>
  );
}
