// يصدّر قائمة قنوات يوتيوب إلى JSON لتطبيق الهاتف (assets/data/youtube_channels.json).
// الاستعمال: node scripts/export-channels.mjs [مسار الملف الناتج]
import { writeFileSync } from "node:fs";
import { CHANNELS } from "../src/features/tools/channels-data.ts";

const out = process.argv[2] ?? "youtube_channels.json";
const data = { v: 1, checked: "2026-12-10", categories: CHANNELS };
writeFileSync(out, JSON.stringify(data, null, 1) + "\n", "utf8");
console.log(`${out}: ${CHANNELS.length} مادّة، ${CHANNELS.reduce((n, c) => n + c.channels.length, 0)} قناة`);
