/* الاسم الأوّل كما يُنادى به صاحبه: «عبد الرحمان» و«نور الهدى» اسم واحد لا كلمتان */
const PAIR = /^(عبد|عبيد|أبو|ابو|أم|نور|محمد|محمّد|abd|abdel|abdul|nour|noor|mohamed|mohammed)$/iu;
const TAIL = /^(ال|el$|al$|er$|ar$|es$|as$|ed$|el[- ]|al[- ])/iu;

export function shortName(name: string): string {
  const w = name.trim().split(/\s+/);
  if (w.length < 2) return w[0] ?? "";
  /* «محمد الأمين» اسم مركّب، أمّا «محمد بوعلام» فالأوّل وحده يكفي */
  const joins = /^(عبد|عبيد|أبو|ابو|أم|abd|abdel|abdul)$/iu.test(w[0]) || (PAIR.test(w[0]) && TAIL.test(w[1]));
  if (!joins) return w[0];
  return /^(el|al|er|ar|es|as|ed)$/i.test(w[1]) && w[2] ? w.slice(0, 3).join(" ") : `${w[0]} ${w[1]}`;
}
