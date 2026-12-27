/* فيديوهات الشرح من R2 (‎/media/v في media.mjs). لا يُنزَّل الفيديو قبل الضغط.
   🔒 توضع داخل data-buy-hide: فيها كلام عن الدفع في الموقع، وسياسة Google Play
   لا تسمح به داخل التطبيق. */
export interface GuideFilm { name: string; title: string; text: string; time: string }

export const FILMS: Record<"student" | "teacher" | "pay" | "iphone", GuideFilm> = {
  student: { name: "student", title: "المنصّة للتلميذ", text: "الملخّصات والحوليات والخبّاشة والغرف وحساب المعدّل.", time: "دقيقة" },
  teacher: { name: "teacher", title: "المنصّة للأستاذ", text: "الغرفة والسبورة وبيع الحصص، ومتى تصلك أرباحك.", time: "دقيقة و12 ثانية" },
  pay: { name: "pay", title: "كيف تدفع وتدرس في التطبيق", text: "بالبطاقة الذهبية، أو BaridiMob، أو من مكتب البريد.", time: "دقيقة و18 ثانية" },
  iphone: { name: "iphone", title: "BacZone على الآيفون", text: "إضافة التطبيق إلى الشاشة الرئيسية من Safari.", time: "29 ثانية" },
};

export function GuideVideo({ film }: { film: GuideFilm }) {
  return (
    <figure className="bz-film">
      <video src={`/media/v/${film.name}.mp4`} poster={`/media/v/${film.name}.jpg`} width={1080} height={1920} controls playsInline preload="none" aria-label={film.title} />
      <figcaption><b>{film.title}</b><span>{film.text}</span><small>{film.time}</small></figcaption>
    </figure>
  );
}
