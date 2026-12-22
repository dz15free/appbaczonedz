import { auth } from "@/lib/firebase/config";

/** ترويسة الدخول لطلبات الخادم. فارغة إن لم يكن هناك مستخدم — والخادم
 *  يرفض حينها ما يحتاج هويّة. لا نُرسل `uid` في الطلب أبداً كدليل: يستطيع
 *  أيّ أحد كتابة معرّف غيره، أمّا الرمز فلا يُزوَّر. */
export async function authHeader(): Promise<Record<string, string>> {
  try {
    /* بعد تحديث الصفحة تُستعاد الجلسة في لحظات: بلا هذا الانتظار يخرج
       الطلب الأوّل بلا هويّة وصاحبه مسجَّل. */
    await auth?.authStateReady();
    const token = await auth?.currentUser?.getIdToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}
