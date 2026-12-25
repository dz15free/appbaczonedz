import { ARCHIVE } from "@/features/annales/annales-data";
import { SPEC_INDEX } from "@/features/guide/spec-index";
import { GUIDES } from "@/features/guides/guides-data";
import APP_GUIDE from "@/features/help/app-guide.json";
import { LESSONS, OFFICIAL_STREAMS, TRACKS } from "@/features/study/curriculum";
import { PARTNER, PARTNER_SUMMARIES } from "@/features/summaries/partner-summaries";
import { CHANNELS } from "@/features/tools/channels-data";

/* ════════════════════════════════════════════════════════════
   محتوى الموقع لتطبيق الهاتف: /app-data/<ملفّ>

   يُبنى من المصادر نفسها التي تقرؤها صفحات الموقع، فما يُضاف هنا
   (حوليات، قناة، دليل، درس، ملخّص) يظهر في التطبيق وحده بعد النشر
   بلا تحديث من المتجر. وفي التطبيق نسخة مضمَّنة للعمل بلا إنترنت.

   لا تغيّر أسماء الحقول: التطبيقات المثبَّتة تقرؤها (lib/domain/models).
════════════════════════════════════════════════════════════ */
const FILES: Record<string, () => unknown> = {
  // دليل التطبيق: عدّل النصّ في app-guide.json. ميزة لإصدار جديد؟ "from": "1.2.0".
  "app-guide.json": () => APP_GUIDE,
  "papers.json": () => ARCHIVE,
  "channels.json": () => ({ v: 1, categories: CHANNELS }),
  "guides.json": () => ({
    v: 1,
    guides: GUIDES.map((g) => ({
      slug: g.slug,
      title: g.title,
      description: g.description,
      audience: g.audience,
      minutes: g.readMinutes,
      sections: g.sections.map((s) => ({ id: s.id, title: s.title })),
      faq: g.faq.length,
    })),
    specialties: SPEC_INDEX.map((s) => ({ slug: s.slug, ar: s.ar, fr: s.fr, field: s.field })),
  }),
  "curriculum.json": () => ({
    v: 1,
    streams: OFFICIAL_STREAMS,
    tracks: TRACKS.map(({ id, subject, streams, pending }) => ({ id, subject, streams, ...(pending ? { pending } : {}) })),
    lessons: LESSONS.map(({ id, title, unit, track, order, trimester }) => ({ id, title, unit, track, order, trimester })),
  }),
  "partner-summaries.json": () => ({
    v: 1,
    items: PARTNER_SUMMARIES.map(({ slug, title, subject, drive, pages, tracks, units, about, points, tip }) => ({
      slug, title, subject, drive, pages, tracks, units, about, points, tip,
      by: PARTNER.name,
      channel: PARTNER.telegram,
      page: `${PARTNER.path}/${slug}`,
    })),
  }),
};

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(FILES).map((file) => ({ file }));
}

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const make = FILES[(await params).file];
  return make ? Response.json(make()) : new Response(null, { status: 404 });
}
