import { redirect } from "next/navigation";

/* رابط محادثة الدفع في الإشعارات.
   إصدارات التطبيق حتى 1.1.5 تفتح `/messages/<uid>_pay` بشاشتها الأصلية،
   وتلك لا تعرف خيط الدفع فتظهر فارغة. هذا الرابط لا تعرفه، فتفتحه صفحةً
   من الموقع داخل التطبيق، وهنا يُحوَّل إلى المحادثة نفسها. */
export default async function PayChat({ params, searchParams }: {
  params: Promise<{ uid: string }>; searchParams: Promise<{ name?: string | string[] }>;
}) {
  const { uid } = await params;
  const { name } = await searchParams;
  if (!/^[A-Za-z0-9_-]{4,128}$/.test(uid)) redirect("/messages");
  redirect(`/messages/${uid}_pay${typeof name === "string" ? `?name=${encodeURIComponent(name.slice(0, 80))}` : ""}`);
}
