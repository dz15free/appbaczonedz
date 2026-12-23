"use client";

import type { CSSProperties } from "react";

export interface RewindView { pos: number; total: number; playing: boolean; speed: number; ago: string; fresh: boolean }

/** شريط الإعادة: كمشغّل فيديو. الزمن من اليسار إلى اليمين كما في كلّ مشغّل */
export function RewindBar({ v, onToggle, onSeek, onSpeed, onLive }: { v: RewindView; onToggle: () => void; onSeek: (pos: number) => void; onSpeed: () => void; onLive: () => void }) {
  return (
    <div className="bz-rw" role="group" aria-label="إعادة ما كُتب على السبورة" onPointerDown={(e) => e.stopPropagation()}>
      <p className="bz-rw-ago"><strong>{v.ago}</strong><span>عندك وحدك، والصوت مباشر</span></p>
      <div className="bz-rw-row" dir="ltr">
        <button type="button" className="bz-rw-play" onClick={onToggle} aria-label={v.playing ? "إيقاف مؤقّت" : "تشغيل"}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{v.playing ? <path d="M7 5h3.5v14H7zM13.500 5H17v14h-3.500z" /> : <path d="M8 5l11 7-11 7z" />}</svg>
        </button>
        <input
          type="range" min={0} max={Math.max(1, Math.round(v.total))} step={50} value={Math.round(v.pos)}
          style={{ "--p": `${(v.pos / Math.max(1, v.total)) * 100}%` } as CSSProperties}
          onChange={(e) => onSeek(Number(e.target.value))} aria-label="موضع الإعادة" aria-valuetext={v.ago}
        />
        <button type="button" className="bz-rw-speed" onClick={onSpeed} aria-label={`السرعة ${v.speed}، اضغط لتغييرها`}>{v.speed}×</button>
        <button type="button" className="bz-rw-live" onClick={onLive} dir="rtl"><i aria-hidden="true" />{v.fresh ? "كُتب جديد" : "المباشر"}</button>
      </div>
    </div>
  );
}
