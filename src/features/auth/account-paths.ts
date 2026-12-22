/* ════════════════════════════════════════════════════════════
   بيانات الحساب التي تُمسح عند حذفه — مصدر واحد للحذف الذاتي (المستخدم
   من حسابه) وللحذف من لوحة الإدارة.

   مُعدَّدة صراحةً: مسار منسيّ يعني بيانات يتيمة تبقى إلى الأبد. ويُعاد
   النظر في القائمة كلّما أُضيفت عقدة جديدة مفتاحها معرّف المستخدم.

   ما يبقى عمداً (ومذكور في صفحة حذف الحساب وسياسة الخصوصية):
     • سجلّات البيع والدفع (teacherSales، chargilyPayments، accessCodes):
       قيود مالية لا تُمحى، والأستاذ يُحوَّل له ما بقي من مستحقّاته.
     • الدورات المنشورة التي اشتراها تلاميذ: من دفع لا يفقد ما دفع مقابله.
════════════════════════════════════════════════════════════ */

export const ACCOUNT_PATHS = (uid: string) => [
  `users/${uid}`,
  `userPrivate/${uid}`,
  `friends/${uid}`,
  `friendRequests/${uid}`,
  `sentRequests/${uid}`,
  `notifications/${uid}`,
  `dmThreads/${uid}`,
  `userGroups/${uid}`,
  `flashcards/${uid}`,
  `studyProgress/${uid}`,
  `studyTasks/${uid}`,
  `khabbashaConversations/${uid}`,
  `khabbashaMessages/${uid}`,
  `khabbashaAttachments/${uid}`,
  `khabbashaActive/${uid}`,
  `khabbashaChats/${uid}`,
  `userAccess/${uid}`,
  `purchases/${uid}`,
  `broadcastReads/${uid}`,
  `activity/${uid}`,
  `teacherContact/${uid}`,
  `userCourses/${uid}`,
  `courseProgress/${uid}`,
  `feedProgress/${uid}`,
  `missionClaims/${uid}`,
  `missionManual/${uid}`,
  `presence/${uid}`,
  `moderation/leaderboardExcluded/${uid}`,
];
