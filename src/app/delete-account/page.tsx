import type { Metadata } from "next";
import Link from "next/link";
import { LegalShell } from "@/features/legal/legal-shell";
import { DeleteAccountForm } from "@/features/auth/delete-account-form";

/* صفحة حذف الحساب — مطلوبة في Google Play: رابط ويب يعمل حتى بعد حذف
   التطبيق، ويُذكر في استمارة سلامة البيانات. */
const TITLE = "حذف حسابك في BacZone";
const DESC = "كيف تحذف حسابك في BacZone وبياناتك نهائياً، من الموقع أو من التطبيق، وما الذي يُحذف وما الذي يبقى ولماذا.";
const UPDATED = "2026-12-05";

export const metadata: Metadata = {
  title: TITLE,
  description: DESC,
  alternates: { canonical: "/delete-account" },
  robots: { index: true, follow: true },
};

export default function DeleteAccountPage() {
  return (
    <LegalShell title={TITLE} intro={DESC} path="/delete-account" updated={UPDATED} afterContent={<div className="mx-auto max-w-xl px-4 pb-14"><DeleteAccountForm /></div>}>
      <h2>كيف تحذف حسابك</h2>
      <ol>
        <li>سجّل الدخول إلى حسابك في BacZone، من الموقع أو من التطبيق.</li>
        <li>افتح هذه الصفحة: <b dir="ltr">baczone.app/delete-account</b> (أو «حسابي ← حذف الحساب»).</li>
        <li>أدخل كلمة المرور واكتب عبارة التأكيد، ثمّ اضغط «احذف حسابي نهائياً».</li>
      </ol>
      <p>الحذف فوري ونهائي، ولا يمكن استرجاع الحساب بعده.</p>

      <h2>ما الذي يُحذف</h2>
      <ul>
        <li>ملفّك الشخصي واسمك وصورتك وشعبتك.</li>
        <li>تقدّمك الدراسي، بطاقات المراجعة، المهامّ، ونقاطك وإنجازاتك.</li>
        <li>محادثاتك مع الخبّاشة، إشعاراتك، أصدقاؤك ومجموعاتك.</li>
        <li>منشوراتك في المجتمع، ووصولك إلى المحتوى المدفوع الذي اشتريته.</li>
        <li>حساب الدخول نفسه (البريد وكلمة المرور).</li>
      </ul>

      <h2>ما الذي يبقى، ولماذا</h2>
      <ul>
        <li><b>سجلّات البيع والدفع:</b> المبلغ والتاريخ ومعرّف العملية، لأنّها قيود مالية نحتاجها لتسوية حقوق الأساتذة ولأيّ مراجعة محاسبية.</li>
        <li><b>الدورات التي نشرها أستاذ واشتراها تلاميذ:</b> تبقى لمن دفع ثمنها. ويمكن للأستاذ طلب سحبها من <Link href="/contact">صفحة الاتّصال</Link>.</li>
        <li><b>رسائلك داخل الغرف والمجموعات:</b> جزء من محادثة جماعية. اطلب حذفها من صفحة الاتّصال إن أردت.</li>
      </ul>
      <p>لا تستطيع الدخول إلى حسابك؟ راسلنا من <Link href="/contact">صفحة الاتّصال</Link> من البريد نفسه المسجّل في الحساب، ونحذفه خلال 7 أيام. التفاصيل في <Link href="/privacy">سياسة الخصوصية</Link>.</p>
    </LegalShell>
  );
}
