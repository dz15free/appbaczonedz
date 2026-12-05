"use client";

import { useState } from "react";
import Link from "next/link";
import { EmailAuthProvider, reauthenticateWithCredential, signOut } from "firebase/auth";
import { auth } from "@/lib/firebase/config";
import { useAuth } from "@/features/auth/auth-provider";

/* نموذج حذف الحساب: كلمة المرور من جديد + كتابة عبارة التأكيد. يعمل في
   الموقع وفي التطبيق (الصفحة نفسها)، ومن خارج التطبيق بعد حذفه. */
const PHRASE = "احذف حسابي";

export function DeleteAccountForm() {
  const { user, loading } = useAuth();
  const [password, setPassword] = useState("");
  const [phrase, setPhrase] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <div role="status" className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5">
        <p className="font-extrabold">حُذف حسابك وبياناتك.</p>
        <p className="mt-1 text-sm text-text-muted">شكراً لأنّك كنت معنا. يمكنك إنشاء حساب جديد متى شئت.</p>
      </div>
    );
  }
  if (loading) return <p className="text-sm text-text-muted">جارٍ التحميل…</p>;
  if (!user) {
    return (
      <div className="rounded-2xl border border-border bg-surface p-5">
        <p className="font-bold">سجّل الدخول أوّلاً إلى الحساب الذي تريد حذفه.</p>
        <Link href="/login?next=/delete-account" className="mt-3 inline-flex rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white">تسجيل الدخول</Link>
        <p className="mt-3 text-sm text-text-muted">لا تستطيع الدخول؟ اطلب الحذف من <Link href="/contact" className="font-bold text-primary underline">صفحة الاتّصال</Link> من البريد المسجّل في حسابك، ونحذفه خلال 7 أيام.</p>
      </div>
    );
  }

  const ready = password.length > 0 && phrase.trim() === PHRASE && !busy;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || !user?.email) return;
    setBusy(true); setErr("");
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
    } catch {
      setBusy(false); setErr("كلمة المرور غير صحيحة."); return;
    }
    try {
      const token = await user.getIdToken(true);
      const res = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ confirm: "DELETE" }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) { setErr(data.error || "تعذّر الحذف. أعد المحاولة."); setBusy(false); return; }
      await signOut(auth).catch(() => {});
      setDone(true);
    } catch {
      setErr("تعذّر الاتّصال بالخادم. أعد المحاولة."); setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-danger/30 bg-danger/5 p-5">
      <p className="text-sm">الحساب: <b dir="ltr">{user.email}</b></p>
      <label className="block text-sm font-bold" htmlFor="del-pass">كلمة المرور</label>
      <input id="del-pass" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)}
        className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-base outline-none focus:border-danger" />
      <label className="block text-sm font-bold" htmlFor="del-phrase">اكتب «{PHRASE}» للتأكيد</label>
      <input id="del-phrase" value={phrase} onChange={(e) => setPhrase(e.target.value)}
        className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-base outline-none focus:border-danger" />
      {err && <p role="alert" className="text-sm font-bold text-danger">{err}</p>}
      <button type="submit" disabled={!ready}
        className="w-full rounded-xl bg-danger py-3 text-sm font-extrabold text-white disabled:opacity-40">
        {busy ? "جارٍ الحذف…" : "احذف حسابي نهائياً"}
      </button>
    </form>
  );
}
