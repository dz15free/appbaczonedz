import type { Metadata } from "next";

/* ════════════════════════════════════════════════════════════
   صفحة «لا اتّصال» — يعرضها خادم الخدمة حين تنقطع الشبكة

   تُعرض من الكاش بلا JavaScript الموقع (ملفّاته غير محفوظة)، لذلك:
   • لا أزرار تحتاج React: «أعد المحاولة» رابطٌ عاديّ.
   • سكربت صغير مضمَّن يسأل الموقع ويُعيد فتح الصفحة وحده حين يجيب.
   • التنسيق من design-v9.css (يحفظه خادم الخدمة مع الصفحة).
   ولا وعود كاذبة: الأدوات تحتاج الإنترنت، فلا نقول غير ذلك.
   ════════════════════════════════════════════════════════════ */

export const metadata: Metadata = {
  title: "لا يوجد اتّصال",
  robots: { index: false, follow: false },
};

export const dynamic = "force-static";

/* 🐛 كانت تنتظر حدث `online` وحده، وهو لا يأتي لمن لم تنقطع شبكته أصلاً (طلب
   واحد تعثّر): فيبقى التلميذ أمام «غير متّصل» وهو متّصل. الآن نسأل الموقع كلّ بضع
   ثوانٍ، وحين يجيب نعيد فتح الصفحة نفسها (الغرفة لا الرئيسية). والعدّاد يباعد
   بين الإعادات إن أجاب الموقع وبقيت الصفحة تتعثّر، فلا تدور بلا توقّف. */
const reconnectScript = `
(function(){
  var KEY='bz-offline-tries', busy=false, timer;
  function store(v){ try { if(v===undefined) return JSON.parse(sessionStorage.getItem(KEY)||'null'); sessionStorage.setItem(KEY, JSON.stringify(v)); } catch(e){} return null; }
  function target(){
    if (location.pathname !== '/offline') return location.href;
    return document.referrer && document.referrer.indexOf(location.origin+'/')===0 && document.referrer.indexOf('/offline')<0 ? document.referrer : '/home';
  }
  function open(){ location.pathname === '/offline' ? location.replace(target()) : location.reload(); }
  var last = store(), n = last && Date.now()-last.at < 120000 ? last.n : 0;
  function again(){
    if (busy) return; busy = true; clearTimeout(timer);
    var ctl = window.AbortController ? new AbortController() : null, late = setTimeout(function(){ ctl && ctl.abort(); }, 8000);
    fetch('/icon-72.png?ping='+Date.now(), { method:'HEAD', cache:'no-store', signal: ctl ? ctl.signal : undefined })
      .then(function(r){ if(!r.ok) throw 0; store({ n:n+1, at:Date.now() }); open(); })
      .catch(function(){ timer = setTimeout(again, 4000); })
      .then(function(){ clearTimeout(late); busy = false; });
  }
  timer = setTimeout(again, Math.min(1500 * Math.pow(2, n), 30000));
  window.addEventListener('online', function(){ setTimeout(again, 400); });
  document.addEventListener('visibilitychange', function(){ if (!document.hidden && n < 3) again(); });
  /* إن كانت ملفّات الموقع محفوظة في الهاتف أعاد React رسم الصفحة، فيضيع النصّ
     ومستمع الزرّ: نكتب النصّ دورياً ونسمع النقر من المستند نفسه */
  var words = { h:'تعذّر الوصول إلى المنصّة', p:'الشبكة ضعيفة أو تعثّرت لحظة. نعيد المحاولة وحدنا، ونرجعك إلى الصفحة نفسها.', w:'نعيد المحاولة…' };
  function paint(){
    if (navigator.onLine === false) return;
    for (var k in words) { var el = document.getElementById('bz-off-'+k); if (el && el.textContent !== words[k]) el.textContent = words[k]; }
  }
  paint(); setInterval(paint, 300);
  document.addEventListener('click', function(e){
    if (!e.target || !e.target.closest || !e.target.closest('#bz-off-b')) return;
    e.preventDefault(); e.stopPropagation(); open();
  }, true);
})();
`;

export default function OfflinePage() {
  return (
    <main className="bz-offline" dir="rtl">
      <div className="bz-offline-card">
        <div className="bz-offline-mark" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon-192.png?v=4" alt="" width={64} height={64} />
          <span className="bz-offline-dot" />
        </div>

        <h1 id="bz-off-h" suppressHydrationWarning>أنت غير متّصل بالإنترنت</h1>
        <p id="bz-off-p" className="bz-offline-lede" suppressHydrationWarning>
          لا بأس — حين يعود الاتّصال نُعيدك إلى حيث كنت تلقائياً.
        </p>

        <p className="bz-offline-wait"><span aria-hidden="true" /> <b id="bz-off-w" style={{ font: "inherit" }} suppressHydrationWarning>ننتظر عودة الاتّصال…</b></p>

        <a id="bz-off-b" href="/home" className="bz-offline-btn">أعد المحاولة</a>

        <div className="bz-offline-tips">
          <p className="bz-offline-tips-h">في الأثناء</p>
          <ul>
            <li>تأكّد من الويفي أو بيانات الهاتف، أو جرّب وضع الطيران ثمّ أعده.</li>
            <li>إن كنت في غرفة صوتية، تعود إليها بإعادة فتحها بعد الاتّصال.</li>
            <li>لا تضيّع الوقت: خذ ورقة وراجع آخر درس — ٢٥ دقيقة تركيز ثمّ ٥ راحة.</li>
          </ul>
        </div>
      </div>
      <script dangerouslySetInnerHTML={{ __html: reconnectScript }} />
    </main>
  );
}
