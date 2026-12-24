"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faMagnifyingGlass, faXmark, faUsers, faLayerGroup, faUser, faSpinner, faComment, faBookOpen,
} from "@fortawesome/free-solid-svg-icons";
import { ref, query, orderByChild, limitToFirst, limitToLast, get } from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import { rank } from "@/lib/search-match";
import { searchUsers } from "@/features/community/social";
import { useAuth } from "@/features/auth/auth-provider";
import { useSiteSubjects } from "@/features/study/subjects-store";
import { LiveAvatar } from "@/components/ui/live-avatar";

interface Result {
  id: string;
  name: string;
  sub?: string;
  href: string;
  kind: "room" | "group" | "user" | "post" | "library";
}

const ICON = { room: faUsers, group: faLayerGroup, user: faUser, post: faComment, library: faBookOpen };
const LABEL = { room: "غرفة", group: "مجموعة", user: "تلميذ", post: "منشور", library: "مكتبة" };

/* القوائم تُنزَّل مرّة واحدة لكلّ فتح للنافذة ثمّ تُصفّى مع كلّ حرف: كانت
   تُنزَّل كلّها من جديد عند كلّ توقّف عن الكتابة. */
type Row = Record<string, unknown> & { id: string };
const text = (v: unknown) => (typeof v === "string" ? v : "");
async function rows(path: string, by: string, last: boolean, n: number): Promise<Row[]> {
  try {
    const snap = await get(query(ref(rtdb, path), orderByChild(by), last ? limitToLast(n) : limitToFirst(n)));
    return Object.entries((snap.val() ?? {}) as Record<string, object>).map(([id, v]) => ({ ...v, id }) as Row);
  } catch { return []; }
}
const loadAll = () => Promise.all([
  /* المرآة العامّة لا العقدة الكاملة: قراءة `rooms` كانت تُنزّل دردشة كلّ غرفة */
  rows("roomsPublic", "name", false, 200),
  rows("groups", "name", false, 200),
  rows("community/posts", "createdAt", true, 300),
  rows("library", "createdAt", true, 300),
]);

async function searchAll(q: string, all: Awaited<ReturnType<typeof loadAll>>, myUid: string, subject: (id?: string) => string): Promise<Result[]> {
  const [rooms, groups, posts, library] = all;
  const people = await searchUsers(q, myUid);
  return [
    ...people.slice(0, 8).map((u): Result => ({
      id: u.uid, name: u.name, kind: "user", href: `/u/${u.uid}?name=${encodeURIComponent(u.name)}`,
      sub: u.role === "teacher" ? `أستاذ ${subject(u.teachSubject)}`.trim() : u.role === "admin" ? "إدارة BacZone" : u.track || undefined,
    })),
    /* الخاصّة لا تُكتشف بجزء من اسمها؛ الدخول إليها بالرابط أو بالاسم كاملاً */
    ...rank(q, rooms.filter((r) => r.type !== "private"), (r) => [text(r.name), text(r.ownerName), subject(text(r.subject))], 6)
      .map((r): Result => ({ id: r.id, name: text(r.name), sub: [subject(text(r.subject)), text(r.ownerName)].filter(Boolean).join(" · "), href: `/rooms/${r.id}`, kind: "room" })),
    ...rank(q, library, (e) => [text(e.title), text(e.chapter), text(e.uploaderName), text(e.description), subject(text(e.subject))], 6)
      .map((e): Result => ({ id: e.id, name: text(e.title) || "ملفّ", sub: [subject(text(e.subject)), text(e.uploaderName)].filter(Boolean).join(" · "), href: `/library?item=${e.id}`, kind: "library" })),
    ...rank(q, groups, (g) => [text(g.name), text(g.description), subject(text(g.subject))], 6)
      .map((g): Result => ({ id: g.id, name: text(g.name), sub: subject(text(g.subject)) || undefined, href: `/groups/${g.id}`, kind: "group" })),
    ...rank(q, posts.filter((p) => !p.visibility || p.visibility === "public").reverse(), (p) => [text(p.text), text(p.authorName)], 6)
      .map((p): Result => ({ id: p.id, name: text(p.text).slice(0, 80) || "منشور", sub: p.authorName ? `بقلم ${text(p.authorName)}` : undefined, href: `/community/${p.id}`, kind: "post" })),
  ];
}

interface Props { onClose: () => void; }

export function SearchModal({ onClose }: Props) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(false);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lists = useRef<ReturnType<typeof loadAll> | null>(null);
  const latest = useRef(0);
  const { user } = useAuth();
  const subjects = useSiteSubjects();

  useEffect(() => { inputRef.current?.focus(); }, []);

  useEffect(() => {
    if (debounce.current) clearTimeout(debounce.current);
    if (q.trim().length < 2) { setResults([]); return; }
    const turn = ++latest.current;
    debounce.current = setTimeout(async () => {
      setLoading(true);
      try {
        lists.current ??= loadAll();
        const found = await searchAll(q.trim(), await lists.current, user?.uid ?? "", (id) => subjects.find((x) => x.id === id)?.name ?? "");
        /* جواب بحث أقدم وصل متأخّراً لا يمحو الأحدث */
        if (turn === latest.current) setResults(found);
      } finally { if (turn === latest.current) setLoading(false); }
    }, 300);
    return () => { if (debounce.current) clearTimeout(debounce.current); };
  }, [q]);

  // Escape يُغلق
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  const rooms = results.filter((r) => r.kind === "room");
  const groups = results.filter((r) => r.kind === "group");
  const users = results.filter((r) => r.kind === "user");
  const posts = results.filter((r) => r.kind === "post");
  const library = results.filter((r) => r.kind === "library");

  function Section({ title, items }: { title: string; items: Result[] }) {
    if (!items.length) return null;
    return (
      <div className="mb-3.5 last:mb-0">
        <p className="bz-srch-sec">{title}<span>{items.length}</span></p>
        <div className="space-y-1">
          {items.map((r) => (
            <Link key={r.id} href={r.href} onClick={onClose} className="bz-srch-row">
              {r.kind === "user" ? <LiveAvatar uid={r.id} name={r.name} size="md" className="shrink-0" /> : (
                <span className="bz-srch-ic" data-kind={r.kind}>
                  <FontAwesomeIcon icon={ICON[r.kind]} className="h-4 w-4" />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="bz-srch-t">{r.name}</span>
                {r.sub && <span className="bz-srch-s">{r.sub}</span>}
              </span>
              {r.kind !== "user" && <span className="bz-srch-tag">{LABEL[r.kind]}</span>}
            </Link>
          ))}
        </div>
      </div>
    );
  }

  /* اقتراحات جاهزة: نافذة بحث فارغة تُخبر المستخدم «اكتب» ولا تساعده.
     هذه الوجهات هي أكثر ما يُبحث عنه فعلاً. */
  const SUGGEST = [
    { href: "/courses", label: "الدورات" },
    { href: "/rooms", label: "غرف المراجعة" },
    { href: "/library", label: "المكتبة" },
    { href: "/specialties", label: "التخصّصات الجامعية" },
    { href: "/calculate", label: "حساب المعدّل" },
  ];

  return (
    <div className="bz-srch-back" onClick={onClose} role="dialog" aria-modal="true" aria-label="البحث">
      <div className="bz-srch" onClick={(e) => e.stopPropagation()}>
        {/* ــ حقل البحث ــ */}
        <div className="bz-srch-head">
          <span className="bz-srch-glass">
            <FontAwesomeIcon icon={faMagnifyingGlass} className="h-[17px] w-[17px]" />
          </span>
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ابحث عن أستاذ، غرفة، ملخّص، أو زميل…"
            aria-label="ابحث في المنصّة"
            /* ١٦px إلزامي: أقلّ منه يجعل Safari على iPhone يُكبّر
               الصفحة لحظة اللمس فتخرج النافذة عن مكانها. */
            className="min-w-0 flex-1 bg-transparent text-[16px] font-bold outline-none placeholder:font-medium placeholder:text-text-muted"
          />
          {loading ? (
            <FontAwesomeIcon icon={faSpinner} className="h-4 w-4 shrink-0 animate-spin text-primary" />
          ) : q ? (
            <button onClick={() => setQ("")} aria-label="مسح" className="bz-srch-x">
              <FontAwesomeIcon icon={faXmark} className="h-3.5 w-3.5" />
            </button>
          ) : (
            /* تلميح لوحة المفاتيح — يظهر على الحاسوب وحده */
            <kbd className="bz-srch-kbd">Esc</kbd>
          )}
        </div>

        {/* ــ النتائج ــ */}
        <div className="bz-srch-body">
          {q.trim().length < 2 ? (
            <div className="px-1 py-2">
              <p className="bz-srch-sec">وجهات سريعة</p>
              <div className="flex flex-wrap gap-2 px-1 pt-1">
                {SUGGEST.map((x) => (
                  <Link key={x.href} href={x.href} onClick={onClose} className="bz-srch-chip">
                    {x.label}
                  </Link>
                ))}
              </div>
              <p className="mt-4 px-1 text-[12px] font-semibold text-text-muted">
                اكتب حرفين على الأقل للبحث في الأشخاص والغرف والمكتبة والمجموعات والمنشورات. تكفي أيّ كلمة من الاسم.
              </p>
            </div>
          ) : loading && results.length === 0 ? (
            <div className="space-y-2 p-1">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center gap-3 rounded-2xl px-3 py-2.5">
                  <span className="h-10 w-10 shrink-0 animate-pulse rounded-xl bg-border/70" />
                  <span className="flex-1 space-y-1.5">
                    <span className="block h-3 w-1/3 animate-pulse rounded bg-border/70" />
                    <span className="block h-2.5 w-1/5 animate-pulse rounded bg-border/50" />
                  </span>
                </div>
              ))}
            </div>
          ) : results.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <span className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-full bg-primary/10 text-primary">
                <FontAwesomeIcon icon={faMagnifyingGlass} className="h-5 w-5" />
              </span>
              <p className="text-[14.5px] font-extrabold text-text-primary">لا نتائج لـ «{q}»</p>
              <p className="mx-auto mt-1.5 max-w-xs text-[12.5px] leading-relaxed text-text-muted">
                جرّب كلمة أقصر، أو تصفّح الوجهات السريعة.
              </p>
            </div>
          ) : (
            <>
              <Section title="الأشخاص" items={users} />
              <Section title="الغرف" items={rooms} />
              <Section title="المكتبة" items={library} />
              <Section title="المجموعات" items={groups} />
              <Section title="المنشورات" items={posts} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
