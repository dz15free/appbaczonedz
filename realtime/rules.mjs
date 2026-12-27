/* من يحقّ له أن يقرأ ماذا؟

   الوسيط يقرأ من Firebase بصلاحية الخادم، فهو المسؤول عن ألّا يصل إلى أحد
   ما لا تسمح به القواعد. ولا نعيد هنا كتابة القواعد ولا نثق بنسخة منها في
   الكود: تُقرأ القواعد **المنشورة** نفسها، ويُحسم هنا البسيط منها وحده
   (مسجّل أم لا، صاحب المسار أم لا). كلّ ما عدا ذلك — وكلّ ما لا نفهمه — يعود
   null، فيُسأل Firebase نفسه برمز المستخدم. الشكّ لا يصير إذناً أبداً. */

/** القواعد ملفّ JSON فيه تعليقات */
export function parseRules(text) {
  let out = "", i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === '"') {
      const from = i++;
      while (i < text.length && text[i] !== '"') i += text[i] === "\\" ? 2 : 1;
      out += text.slice(from, ++i);
    } else if (c === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
    } else if (c === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end < 0 ? text.length : end + 2;
    } else { out += c; i++; }
  }
  const rules = JSON.parse(out.replace(/,(\s*[}\]])/g, "$1")).rules;
  if (!rules || typeof rules !== "object") throw new Error("no rules");
  return rules;
}

/** true أو false، أو null حين لا يكفي ما نعرفه هنا للحكم */
export function decide(expression, uid, vars) {
  if (expression === true || expression === false) return expression;
  const s = String(expression);
  /* تعبير نمطيّ أو شرط ثلاثيّ: قد يُخدع القارئ البسيط أدناه، فلا نحاول */
  if (/[?`\\]|\.matches\s*\(|\/\//.test(s)) return null;
  let i = 0;
  const space = () => { while (/\s/.test(s[i] ?? "")) i++; };
  const both = (a, b) => (a === false || b === false ? false : a === null || b === null ? null : true);
  const either = (a, b) => (a === true || b === true ? true : a === null || b === null ? null : false);
  const chain = (next, op, join) => {
    let v = next();
    for (space(); s.startsWith(op, i); space()) { i += 2; v = join(v, next()); }
    return v;
  };
  const any = () => chain(all, "||", either);
  const all = () => chain(one, "&&", both);
  function one() {
    space();
    if (s[i] === "!" && s[i + 1] !== "=") { i++; const v = one(); return v === null ? null : !v; }
    if (s[i] === "(") {
      i++;
      const v = any();
      space();
      if (s[i] !== ")") throw new Error("paren");
      i++;
      space();
      if (i < s.length && s[i] !== ")" && !s.startsWith("&&", i) && !s.startsWith("||", i)) throw new Error("after group");
      return v;
    }
    const from = i;
    let depth = 0;
    for (; i < s.length; i++) {
      const c = s[i];
      if (c === "'" || c === '"') { i = s.indexOf(c, i + 1); if (i < 0) throw new Error("quote"); continue; }
      if (c === "(") depth++;
      else if (c === ")") { if (!depth) break; depth--; }
      else if (!depth && (s.startsWith("&&", i) || s.startsWith("||", i))) break;
    }
    return atom(s.slice(from, i).replace(/\s+/g, ""));
  }
  function atom(a) {
    if (a === "true" || a === "false") return a === "true";
    if (/^auth(\.uid)?!==?null$/.test(a)) return uid !== null;
    if (/^auth(\.uid)?===?null$/.test(a)) return uid === null;
    const own = /^auth\.uid===?(\$\w+)$/.exec(a) ?? /^(\$\w+)===?auth\.uid$/.exec(a);
    if (own) return Object.hasOwn(vars, own[1]) ? uid !== null && vars[own[1]] === uid : null;
    const has = /^(\$\w+)\.contains\(auth\.uid\)$/.exec(a);
    if (has && uid !== null && Object.hasOwn(vars, has[1])) return vars[has[1]].includes(uid);
    /* بلا دخول، كلّ شرط على auth.uid لا يتحقّق — لكن لا نبني على ذلك: null */
    return null;
  }
  try {
    const v = any();
    space();
    return i === s.length ? v : null;
  } catch { return null; }
}

/** القراءة مسموحة إن سمحت بها قاعدة عند المسار أو فوقه.
 *  `ask` هو أعمق مسار عنده قاعدة تحتاج إلى سؤال Firebase. */
export function mayRead(rules, path, uid) {
  if (!rules) return { ok: null, ask: path };
  let node = rules, ask = null;
  const vars = Object.create(null);
  for (let d = 0; ; d++) {
    if (node && typeof node === "object" && Object.hasOwn(node, ".read")) {
      const v = decide(node[".read"], uid, vars);
      if (v === true) return { ok: true, ask: null };
      if (v === null) ask = path.slice(0, d);
    }
    if (d === path.length || !node || typeof node !== "object") break;
    const key = path[d];
    if (!key.startsWith("$") && !key.startsWith(".") && Object.hasOwn(node, key)) node = node[key];
    else {
      const wild = Object.keys(node).find((k) => k.startsWith("$"));
      if (!wild) break;
      vars[wild] = key;
      node = node[wild];
    }
  }
  return { ok: ask ? null : false, ask };
}
