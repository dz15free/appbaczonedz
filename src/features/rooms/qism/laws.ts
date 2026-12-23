/* ════════════════════════════════════════════════════════════
   لوحات المفاتيح والقوانين الجاهزة لكلّ مادّة

   كلّ قانون هنا من المنهاج الجزائري للسنة الثالثة ثانوي، بترميزه
   المتداول (وسيط، ناظمية، ثابت الزمن…). لا أرقام تمارين.
   ════════════════════════════════════════════════════════════ */

/** زرّ في اللوحة: ما يظهر عليه (LaTeX) وما يضعه. `□` خانة تُملأ */
export interface PadKey { k: string; put?: string; say?: string; wide?: boolean }
export interface Pad { id: string; name: string; keys: PadKey[]; chem?: boolean }

const k = (label: string, put?: string, say?: string, wide?: boolean): PadKey => ({ k: label, put, say, wide });

export const PADS: Pad[] = [
  { id: "math", name: "رياضيات", keys: [
    k("\\frac{□}{□}", "\\frac{}{}", "كسر"), k("\\sqrt{□}", "\\sqrt{}", "جذر"), k("x^{2}", "^{2}", "مربّع"), k("x^{□}", "^{}", "أسّ"), k("x_{□}", "_{}", "دليل"), k("e^{□}", "e^{}", "أسّية"),
    k("\\ln", "\\ln ()", "لوغاريتم"), k("\\lim", "\\lim_{x→}", "نهاية"), k("∫_{a}^{b}", "∫_{}^{}", "تكامل بحدود"), k("∑", "∑_{}^{}", "مجموع"), k("f'(x)", "f'(x)", "مشتقّة"), k("|x|", "\\left|\\right|", "قيمة مطلقة"),
    k("∞"), k("→", "→"), k("≤"), k("≥"), k("≠"), k("∈"), k("ℝ"), k("ℕ"), k("ℤ"), k("ℂ"), k("∪"), k("∩"),
    k("⇒"), k("⇔"), k("\\vec{u}", "\\vec{}", "شعاع"), k("\\overline{z}", "\\overline{}", "مرافق"), k("C_{n}^{p}", "C_{}^{}", "توفيقة"), k("\\sin", "\\sin ()"), k("\\cos", "\\cos ()"), k("\\tan", "\\tan ()"),
    k("\\begin{cases}□\\\\□\\end{cases}", "\\begin{cases}{}\\\\{}\\end{cases}", "جملة معادلتين"), k("\\begin{pmatrix}x\\\\y\\end{pmatrix}", "\\begin{pmatrix}{}\\\\{}\\\\{}\\end{pmatrix}", "إحداثيات شعاع"), k("≡"), k("\\sqrt[3]{□}", "\\sqrt[{}]{}", "جذر نوني"), k("Δ"), k("∅"),
  ] },
  { id: "phys", name: "فيزياء", keys: [
    k("\\vec{F}", "\\vec{}", "شعاع"), k("\\frac{□}{□}", "\\frac{}{}", "كسر"), k("\\frac{dx}{dt}", "\\frac{d{}}{dt}", "مشتقّة بالنسبة للزمن"), k("∑\\vec{F}", "∑\\vec{F}", "مجموع القوى"), k("x^{□}", "^{}", "أسّ"), k("x_{□}", "_{}", "دليل"),
    k("\\sqrt{□}", "\\sqrt{}", "جذر"), k("e^{□}", "e^{}", "أسّية"), k("×10^{n}", "×10^{}", "قوّة عشرة"), k("^{A}_{Z}X", "_{}^{}{}", "نواة"), k("\\ln", "\\ln ()"), k("Δ"),
    k("τ"), k("λ"), k("ω"), k("φ"), k("θ"), k("α"), k("β"), k("γ"), k("ρ"), k("μ"), k("η"), k("Ω"),
    k("\\text{m·s}^{-1}", "\\text{ m·s}^{-1}", "متر في الثانية"), k("\\text{m·s}^{-2}", "\\text{ m·s}^{-2}"), k("\\text{N}", "\\text{ N}"), k("\\text{J}", "\\text{ J}"), k("\\text{V}", "\\text{ V}"), k("\\text{A}", "\\text{ A}"),
    k("\\text{μF}", "\\text{ μF}"), k("\\text{mH}", "\\text{ mH}"), k("\\text{Bq}", "\\text{ Bq}"), k("\\text{MeV}", "\\text{ MeV}"), k("\\text{kg}", "\\text{ kg}"), k("\\text{s}", "\\text{ s}"), k("→"), k("≈"), k("≤"), k("≥"), k("⇒"), k("∞"),
  ] },
  { id: "chem", name: "كيمياء", chem: true, keys: [
    k("→"), k("⇌"), k("="), k("+"), k("X^{+}", "^{+}", "شحنة موجبة"), k("X^{-}", "^{-}", "شحنة سالبة"),
    k("X^{2+}", "^{2+}"), k("X^{2-}", "^{2-}"), k("X^{3+}", "^{3+}"), k("e^{-}", "e^{-}", "إلكترون"), k("[X]", "[]", "تركيز"), k("x_{□}", "_{}", "دليل"),
    k("H_{2}O", undefined, undefined, true), k("H_{3}O^{+}", undefined, undefined, true), k("HO^{-}", undefined, undefined, true), k("CO_{2}", undefined, undefined, true), k("O_{2}"), k("H_{2}"),
    k("COOH", undefined, undefined, true), k("COO^{-}", undefined, undefined, true), k("NH_{3}", undefined, undefined, true), k("NH_{4}^{+}", undefined, undefined, true), k("OH"), k("CH_{3}", undefined, undefined, true),
    k("\\xrightarrow[]{t°}", "\\xrightarrow[]{}", "سهم بشروط", true), k("\\text{(aq)}"), k("\\text{(s)}"), k("\\text{(l)}"), k("\\text{(g)}"), k("↑"), k("↓"),
    k("\\frac{□}{□}", "\\frac{}{}", "كسر"), k("\\text{pH}"), k("\\text{pKa}", undefined, undefined, true), k("K_{a}"), k("\\log", "\\log ()"), k("\\text{mol·L}^{-1}", "\\text{ mol·L}^{-1}", undefined, true), k("τ_{f}"),
  ] },
  { id: "svt", name: "علوم", chem: true, keys: [
    k("→"), k("⇌"), k("+"), k("\\xrightarrow[]{\\text{إنزيم}}", "\\xrightarrow[]{\\text{إنزيم}}", "سهم إنزيمي", true), k("\\text{ADN}"), k("\\text{ARNm}", undefined, undefined, true), k("\\text{ARNt}", undefined, undefined, true),
    k("NH_{2}"), k("COOH", undefined, undefined, true), k("H_{2}O"), k("CO_{2}"), k("O_{2}"), k("H^{+}"), k("e^{-}"), k("\\text{ATP}"), k("\\text{ADP}+P_{i}", undefined, undefined, true), k("\\text{NADH,H}^{+}", undefined, undefined, true), k("\\text{NAD}^{+}", undefined, undefined, true),
    k("\\text{NADPH,H}^{+}", undefined, undefined, true), k("\\text{NADP}^{+}", undefined, undefined, true), k("\\text{FADH}_{2}", undefined, undefined, true), k("C_{6}H_{12}O_{6}", undefined, "غلوكوز", true), k("Na^{+}"), k("K^{+}"), k("Ca^{2+}"), k("Cl^{-}"),
    k("\\text{ES}"), k("V_{i}"), k("K_{m}"), k("[S]"), k("\\text{ mV}"), k("\\text{ ms}"), k("X_{□}", "_{}", "دليل"), k("X^{□}", "^{}", "أسّ"), k("↑"), k("↓"),
  ] },
  { id: "eco", name: "اقتصاد", keys: [
    k("\\frac{□}{□}", "\\frac{}{}", "كسر"), k("x^{□}", "^{}", "أسّ"), k("x_{□}", "_{}", "دليل"), k("∑", "∑_{}^{}", "مجموع"), k("\\overline{x}", "\\overline{}", "وسط"), k("\\sqrt{□}", "\\sqrt{}", "جذر"),
    k("%"), k("×"), k("÷"), k("(1+t)^{n}", undefined, undefined, true), k("(1+t)^{-n}", undefined, undefined, true), k("\\text{دج}", "\\text{ دج}"), k("Δ"), k("≤"), k("≥"), k("≈"), k("⇒"),
  ] },
  { id: "tech", name: "تكنولوجيا", keys: [
    k("\\overline{a}", "\\overline{}", "نفي"), k("·"), k("+"), k("⊕"), k("\\frac{□}{□}", "\\frac{}{}", "كسر"), k("\\sqrt{□}", "\\sqrt{}", "جذر"), k("x^{□}", "^{}", "أسّ"), k("x_{□}", "_{}", "دليل"), k("\\sqrt{3}"),
    k("\\cos φ", undefined, undefined, true), k("\\sin φ", undefined, undefined, true), k("Ω"), k("η"), k("σ"), k("τ"), k("ω"), k("π"), k("Δ"), k("≤"), k("≥"), k("\\text{ V}"), k("\\text{ A}"), k("\\text{ W}"), k("\\text{ N}"), k("\\text{ MPa}", undefined, undefined, true), k("\\text{ mm}^{2}", undefined, undefined, true),
  ] },
];

export interface Law { t: string; e: string; g: string }
const L = (g: string, rows: [string, string][]): Law[] => rows.map(([t, e]) => ({ t, e, g }));

export const LAWS: Record<string, Law[]> = {
  math: [
    ...L("الدوال", [
      ["معادلة المماس", "y=f'(a)(x-a)+f(a)"], ["العدد المشتقّ", "f'(a)=\\lim_{h→0}\\frac{f(a+h)-f(a)}{h}"], ["مشتقّة الجداء", "(uv)'=u'v+uv'"], ["مشتقّة حاصل القسمة", "(\\frac{u}{v})'=\\frac{u'v-uv'}{v^{2}}"],
      ["مشتقّة القوّة", "(u^{n})'=n\\,u'\\,u^{n-1}"], ["مشتقّة الجذر", "(\\sqrt{u})'=\\frac{u'}{2\\sqrt{u}}"], ["مشتقّة الأسّية", "(e^{u})'=u'e^{u}"], ["مشتقّة اللوغاريتم", "(\\ln u)'=\\frac{u'}{u}"],
      ["المميّز", "Δ=b^{2}-4ac"], ["حلول الدرجة الثانية", "x=\\frac{-b±\\sqrt{Δ}}{2a}"],
    ]),
    ...L("النهايات", [
      ["نهاية شهيرة", "\\lim_{x→+∞}\\frac{e^{x}}{x}=+∞"], ["نهاية شهيرة", "\\lim_{x→0}\\frac{e^{x}-1}{x}=1"], ["نهاية شهيرة", "\\lim_{x→+∞}\\frac{\\ln x}{x}=0"], ["نهاية شهيرة", "\\lim_{x→0}\\frac{\\ln (1+x)}{x}=1"], ["نهاية شهيرة", "\\lim_{x→-∞}xe^{x}=0"],
    ]),
    ...L("المتتاليات", [
      ["حسابية: الحدّ العام", "u_{n}=u_{0}+nr"], ["هندسية: الحدّ العام", "u_{n}=u_{0}×q^{n}"], ["مجموع حدود حسابية", "S_{n}=\\frac{n+1}{2}(u_{0}+u_{n})"], ["مجموع حدود هندسية", "S_{n}=u_{0}×\\frac{1-q^{n+1}}{1-q}"],
    ]),
    ...L("التكامل", [
      ["التكامل", "∫_{a}^{b}f(x)dx=F(b)-F(a)"], ["التكامل بالتجزئة", "∫_{a}^{b}u(x)v'(x)dx=[u(x)v(x)]_{a}^{b}-∫_{a}^{b}u'(x)v(x)dx"], ["القيمة المتوسّطة", "μ=\\frac{1}{b-a}∫_{a}^{b}f(x)dx"],
    ]),
    ...L("الاحتمالات", [
      ["احتمال شرطي", "P_{A}(B)=\\frac{P(A∩B)}{P(A)}"], ["الاحتمالات الكلّية", "P(B)=P(A)×P_{A}(B)+P(\\overline{A})×P_{\\overline{A}}(B)"], ["الأمل الرياضي", "E(X)=∑_{i=1}^{n}x_{i}p_{i}"], ["التوفيقات", "C_{n}^{p}=\\frac{n!}{p!(n-p)!}"],
    ]),
    ...L("الأعداد المركّبة والهندسة", [
      ["الطويلة", "\\left|z\\right|=\\sqrt{x^{2}+y^{2}}"], ["الشكل المثلّثي والأسّي", "z=r(\\cos θ+i\\sin θ)=re^{iθ}"], ["دستور موافر", "(\\cos θ+i\\sin θ)^{n}=\\cos nθ+i\\sin nθ"], ["بعد نقطة عن مستوٍ", "d(A,(P))=\\frac{\\left|ax_{A}+by_{A}+cz_{A}+d\\right|}{\\sqrt{a^{2}+b^{2}+c^{2}}}"],
      ["تمثيل وسيطي لمستقيم", "\\begin{cases}x=x_{A}+at\\\\y=y_{A}+bt\\\\z=z_{A}+ct\\end{cases}"],
    ]),
  ],
  physics: [
    ...L("الميكانيك", [
      ["القانون الثاني لنيوتن", "∑\\vec{F}_{ext}=m\\vec{a}_{G}"], ["الجذب العام", "F=G\\frac{m_{1}m_{2}}{r^{2}}"], ["القانون الثالث لكبلر", "\\frac{T^{2}}{r^{3}}=\\frac{4π^{2}}{GM}"], ["سقوط باحتكاك f = kv", "\\frac{dv}{dt}+\\frac{k}{m}v=g(1-\\frac{ρV}{m})"],
      ["الطاقة الحركية", "E_{c}=\\frac{1}{2}mv^{2}"], ["الطاقة الكامنة الثقالية", "E_{pp}=mgh"],
    ]),
    ...L("الكهرباء", [
      ["معادلة شحن المكثّفة", "\\frac{du_{C}}{dt}+\\frac{1}{RC}u_{C}=\\frac{E}{RC}"], ["شحن المكثّفة", "u_{C}(t)=E(1-e^{-\\frac{t}{τ}})"], ["تفريغ المكثّفة", "u_{C}(t)=Ee^{-\\frac{t}{τ}}"], ["ثابت الزمن RC", "τ=RC"], ["طاقة المكثّفة", "E_{C}=\\frac{1}{2}Cu_{C}^{2}"],
      ["معادلة ثنائي القطب RL", "\\frac{di}{dt}+\\frac{R+r}{L}i=\\frac{E}{L}"], ["ظهور التيّار", "i(t)=\\frac{E}{R+r}(1-e^{-\\frac{t}{τ}})"], ["ثابت الزمن RL", "τ=\\frac{L}{R+r}"], ["طاقة الوشيعة", "E_{L}=\\frac{1}{2}Li^{2}"],
    ]),
    ...L("النووي", [
      ["التناقص الإشعاعي", "N(t)=N_{0}e^{-λt}"], ["زمن نصف العمر", "t_{1/2}=\\frac{\\ln 2}{λ}"], ["النشاط", "A(t)=λN(t)"], ["تكافؤ الكتلة والطاقة", "E=Δm×c^{2}"], ["طاقة الربط", "E_{l}=[Zm_{p}+(A-Z)m_{n}-m(X)]c^{2}"], ["انحفاظ العددين", "_{Z}^{A}X→_{Z'}^{A'}Y+_{z}^{a}p"],
    ]),
    ...L("الكيمياء", [
      ["السرعة الحجمية", "v_{vol}=\\frac{1}{V}\\frac{dx}{dt}"], ["الـ pH", "\\text{pH}=-\\log [H_{3}O^{+}]"], ["ثابت الحموضة", "K_{a}=\\frac{[A^{-}][H_{3}O^{+}]}{[AH]}"], ["علاقة الـ pH بالـ pKa", "\\text{pH}=\\text{pKa}+\\log \\frac{[A^{-}]}{[AH]}"],
      ["الجداء الشاردي للماء", "K_{e}=[H_{3}O^{+}][HO^{-}]"], ["نسبة التقدّم النهائي", "τ_{f}=\\frac{x_{f}}{x_{max}}"], ["التكافؤ", "c_{a}V_{a}=c_{b}V_{bE}"], ["كمّية الكهرباء", "Q=I×Δt=z\\,x\\,F"],
    ]),
  ],
  svt: L("التفاعلات", [
    ["النشاط الإنزيمي", "E+S⇌ES→E+P"], ["التركيب الضوئي", "6CO_{2}+12H_{2}O\\xrightarrow[\\text{يخضور}]{\\text{ضوء}}C_{6}H_{12}O_{6}+6O_{2}+6H_{2}O"], ["التنفّس", "C_{6}H_{12}O_{6}+6O_{2}+6H_{2}O→6CO_{2}+12H_{2}O"], ["التخمّر الكحولي", "C_{6}H_{12}O_{6}→2C_{2}H_{5}OH+2CO_{2}"],
    ["التحلّل السكّري", "C_{6}H_{12}O_{6}+2\\text{NAD}^{+}+2\\text{ADP}+2P_{i}→2CH_{3}COCOOH+2\\text{NADH,H}^{+}+2\\text{ATP}"], ["إماهة الـ ATP", "\\text{ATP}+H_{2}O→\\text{ADP}+P_{i}"], ["تشكّل رابطة ببتيدية", "AA_{1}+AA_{2}→AA_{1}-AA_{2}+H_{2}O"],
  ]),
  eco: L("القوانين", [
    ["الجملة بفائدة مركّبة", "A=a(1+t)^{n}"], ["الفائدة البسيطة", "I=\\frac{C×t×n}{100}"], ["الدفعة الثابتة لقرض", "a=V_{0}×\\frac{t}{1-(1+t)^{-n}}"], ["القيمة الحالية الصافية", "VAN=∑_{k=1}^{n}CF_{k}(1+t)^{-k}-I_{0}"], ["نسبة التغيّر", "\\frac{V_{1}-V_{0}}{V_{0}}×100"], ["الوسط الحسابي", "\\overline{x}=\\frac{∑n_{i}x_{i}}{N}"],
  ]),
  tech: L("القوانين", [
    ["قانون أوم", "U=R×I"], ["استطاعة ثلاثي الطور", "P=\\sqrt{3}\\,U\\,I\\cos φ"], ["المردود", "η=\\frac{P_{u}}{P_{a}}"], ["دي مورغان", "\\overline{a+b}=\\overline{a}·\\overline{b}"], ["دي مورغان", "\\overline{a·b}=\\overline{a}+\\overline{b}"], ["أو الحصرية", "a⊕b=\\overline{a}·b+a·\\overline{b}"],
    ["شرط المقاومة", "σ=\\frac{N}{S}≤R_{pe}"], ["إجهاد القصّ", "τ=\\frac{T}{S}"], ["السرعة الزاوية", "ω=\\frac{2πN}{60}"], ["الاستطاعة الميكانيكية", "P=C×ω"],
  ]),
};

const SCI: Record<string, { pad: string; laws: string }> = {
  math: { pad: "math", laws: "math" }, physics: { pad: "phys", laws: "physics" }, "process-eng": { pad: "chem", laws: "physics" }, science: { pad: "svt", laws: "svt" },
  accounting: { pad: "eco", laws: "eco" }, economics: { pad: "eco", laws: "eco" }, "elec-eng": { pad: "tech", laws: "tech" }, "mech-eng": { pad: "tech", laws: "tech" }, "civil-eng": { pad: "tech", laws: "tech" },
};
export const LAW_NAMES: Record<string, string> = { math: "رياضيات", physics: "فيزياء وكيمياء", svt: "علوم", eco: "اقتصاد", tech: "تكنولوجيا" };

/** مادّة فيها معادلات؟ وإلّا لا يظهر زرّ المعادلة في الصفّ الأوّل */
export const mathSubject = (id?: string | null) => !id || id in SCI;
export const padFor = (id?: string | null) => (id && SCI[id]?.pad) || "math";
export const lawsFor = (id?: string | null) => (id && SCI[id]?.laws) || "math";
