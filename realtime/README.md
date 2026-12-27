# وسيط الاتّصال المباشر (rt.baczone.app)

حدّ Firebase المجاني 100 اتّصال مفتوح و10GB تنزيل في الشهر. الوسيط Worker مستقلّ على
Cloudflare يتكلّم بروتوكول Firebase نفسه: كلّ الصفحات تتّصل به، ويتّصل هو بـFirebase
**باتّصال واحد**. البيانات تبقى في Firebase، فالتطبيق يراها كما هي، والرجوع لا يحتاج نقل شيء.

| الملفّ | عمله |
|---|---|
| `worker.mjs` | الباب: الموقع وحده يدخل، ومفتاح الطوارئ |
| `gateway.mjs` | الاتّصالات، حقّ القراءة، الكتابة، `onDisconnect` |
| `upstream.mjs` | الاتّصال الواحد بـFirebase والمستمعات المشتركة |
| `rules.mjs` | يحسم القواعد البسيطة، ويسأل Firebase عن غيرها وقبل كلّ رفض |
| `../src/lib/firebase/gate.ts` | من يمرّ بالوسيط، والرجوع التلقائي إن غاب |

## النشر أوّل مرّة
1. `npx wrangler secret put DATABASE_SECRET -c realtime/wrangler.toml` (سرّ القاعدة نفسه عند الموقع) ثمّ `STATS_KEY`.
2. `npx wrangler deploy -c realtime/wrangler.toml`
3. في `.env.production`: `NEXT_PUBLIC_RTDB_GATE=wss://rt.baczone.app` و`NEXT_PUBLIC_RTDB_GATE_SHARE=0`، ثمّ نشر الموقع. لا يمرّ به أحد بعد.
4. تجربة على جهاز واحد: `localStorage["bz-rt"]="on"` في غرفة تجريبية. يُتحقَّق مع الخادم الحقيقيّ ممّا لم يره
   المحاكي: أنّ أثر الكتابة يصل قبل جوابها (لا وميض)، وأنّ رفض المعاملة القديمة (`if-match`) يعمل.
5. ثمّ رفع النسبة: 10، 50، 100.

## الرجوع
- في لحظة، بلا نشر للموقع: `npx wrangler deploy -c realtime/wrangler.toml --var MODE:direct`
- لجهاز واحد: `localStorage["bz-rt"]="off"`
- إن توقّف الوسيط وحده: الصفحات تعود إلى Firebase بعد نحو 9 ثوانٍ، نصف ساعة.

## بعد نشر قواعد جديدة للقاعدة
الوسيط يعيد قراءتها كلّ ساعة. ما سُمح به حديثاً يعمل فوراً؛ ما **مُنع** حديثاً يحتاج:
`curl -H "x-stats-key: …" https://rt.baczone.app/reload` (و`/stats` للأرقام).

## الاختبار
`npm run test:realtime` — كلّه محليّ على المحاكي، لا يلمس القاعدة الحقيقية.
