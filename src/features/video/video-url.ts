/* رابط فيديو → الحالة التي يشغّلها الجميع. مصدر واحد لمشغّل الغرفة ولقائمة الانتظار. */

export type SourceType = "youtube" | "gdrive" | "direct";

export interface VideoState {
  sourceType: SourceType;
  videoId?: string;
  videoUrl?: string;
  title?: string;
  isPlaying: boolean;
  currentTime: number;
  muted?: boolean; // كتم الصوت — يتحكّم به المالك ويُطبَّق على الجميع
  updatedAt: number;
}

export function detectSource(url: string): SourceType {
  if (/youtu\.be|youtube\.com/i.test(url)) return "youtube";
  if (/drive\.google\.com|docs\.google\.com/i.test(url)) return "gdrive";
  return "direct";
}

export function extractYouTubeId(input: string): string | null {
  const s = input.trim();
  const m = s.match(/(?:youtube\.com\/watch\?(?:[^#\s]*&)?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/|youtube\.com\/live\/)([\w-]{11})/);
  if (m) return m[1];
  if (/^[\w-]{11}$/.test(s)) return s;
  return null;
}

export function gdriveEmbed(url: string): string {
  const m = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (m) return `https://drive.google.com/file/d/${m[1]}/preview`;
  const m2 = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (m2) return `https://drive.google.com/file/d/${m2[1]}/preview`;
  return url;
}

/** `null` حين يكون رابط YouTube بلا معرّف صالح */
export function videoStateFor(picked: string, title?: string): VideoState | null {
  const url = picked.trim();
  if (!url) return null;
  const sourceType = detectSource(url);
  const base = { isPlaying: true, currentTime: 0, updatedAt: Date.now(), ...(title ? { title: title.slice(0, 160) } : {}) };
  if (sourceType === "youtube") {
    const videoId = extractYouTubeId(url);
    return videoId ? { sourceType, videoId, ...base } : null;
  }
  return { sourceType, videoUrl: sourceType === "gdrive" ? gdriveEmbed(url) : url, ...base };
}

export const youtubeThumb = (id: string) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
