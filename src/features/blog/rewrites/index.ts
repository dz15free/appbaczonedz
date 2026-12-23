import type { BlogRewrite } from "./types";
import { BATCH_1 } from "./batch-1";
import { BATCH_2 } from "./batch-2";
import { BATCH_3 } from "./batch-3";
import { BATCH_4 } from "./batch-4";
import { BATCH_5_DZ } from "./batch-5-dz";
import { BATCH_6_REVIEW } from "./batch-6-review";

export type { BlogRewrite } from "./types";

/* المقالات بعد إعادة كتابتها — تُطبَّق من لوحة الأدمن مقالاً مقالاً.
   BATCH_5_DZ: تصحيح المقالات وفق برنامج البكالوريا الجزائرية (ديسمبر 2026).
   BATCH_6_REVIEW: مراجعة ما قبل AdSense (أخطاء علمية + توسيع المقالات الرقيقة).
   إن وُجدت نسختان لرابط واحد تبقى الأحدث وحدها في اللوحة. */
const ALL: BlogRewrite[] = [...BATCH_1, ...BATCH_2, ...BATCH_3, ...BATCH_4, ...BATCH_5_DZ, ...BATCH_6_REVIEW];
export const BLOG_REWRITES: BlogRewrite[] = ALL.filter(
  (rw, i) => !ALL.slice(i + 1).some((later) => later.slug === rw.slug),
);
