// يصدّر فهرس أدلّة المراجعة والتخصّصات الجامعية إلى JSON لتطبيق الهاتف
// (assets/data/bac_guides.json). الفهرس فقط: الأسماء والأوصاف والأقسام؛
// النصّ الكامل يُقرأ من صفحة الموقع داخل التطبيق فيبقى محدَّثاً.
// الاستعمال: node scripts/export-guides.mjs [مسار الملف الناتج]
import { registerHooks } from "node:module";
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve as resolvePath } from "node:path";

const SRC = resolvePath(import.meta.dirname, "../src");
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith("@/")) {
      return next(pathToFileURL(`${SRC}/${spec.slice(2)}.ts`).href, ctx);
    }
    return next(spec, ctx);
  },
});

const { GUIDES } = await import("../src/features/guides/guides-data.ts");
const { SPEC_INDEX } = await import("../src/features/guide/spec-index.ts");

const out = process.argv[2] ?? "bac_guides.json";
const data = {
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
};
writeFileSync(out, JSON.stringify(data, null, 1) + "\n", "utf8");
console.log(`${out}: ${data.guides.length} دليلاً، ${data.specialties.length} تخصّصاً`);
