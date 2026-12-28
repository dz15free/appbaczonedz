"use client";

/* أيقونات «القسم»: خطّ واحد بالسماكة نفسها، كأنّها مرسومة بالطباشير */
const P = {
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  hand: '<path d="M7 12V6.5a1.5 1.5 0 0 1 3 0V11V4.5a1.5 1.5 0 0 1 3 0V11V5.5a1.5 1.5 0 0 1 3 0V12V8.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.5a6 6 0 0 1-5-2.7L4 14.5a1.6 1.6 0 0 1 2.6-1.8L7 13.2"/>',
  book: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11"/>',
  back: '<path d="M4 12a8 8 0 1 0 3-6.2M4 4v4.5h4.5M12 8v4.5l3 1.8"/>',
  q: '<path d="M9 9a3 3 0 1 1 4.2 2.8c-.8.4-1.2 1-1.2 2.2M12 17.5v.1"/>',
  chat: '<path d="M4 5h16v11H10l-4.5 4V16H4z"/>',
  ruler: '<path d="M3 15 15 3l6 6L9 21zM7 11l2 2M10 8l2 2M13 5l2 2"/>',
  compass: '<circle cx="12" cy="5" r="2"/><path d="M11 7 6 20M13 7l5 13M8 15c2.5 1.6 5.5 1.6 8 0"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  undo: '<path d="M9 7 4 12l5 5M4 12h10a5 5 0 0 1 0 10"/>',
  shield: '<path d="M12 3l7 3v5.500c0 4.500-3 7.700-7 9.500-4-1.800-7-5-7-9.500V6z"/><path d="M9 12l2.200 2.200L15.500 10"/>',
  key: '<path d="M8 12a4 4 0 1 0 0 .01M12 12h9M18 12v4M15 12v3"/>',
  target: '<path d="M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/>',
  star: '<path d="M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.500L4 9.7 9.6 9z"/>',
  fx: '<path d="M13 4c-3 0-3 2-3.5 5L8 17c-.5 2-1.5 3-3.5 3M6 10h7M14 12l6 7M20 12l-6 7"/>',
  graph: '<path d="M4 3v17h17M6 16c4 0 4-10 8-10s3 6 6 6"/>',
  table: '<path d="M3 5h18v14H3zM3 10h18M9 5v14"/>',
  bag: '<path d="M4 8h16v12H4zM9 8V5h6v3M4 13h16"/>',
  image: '<path d="M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 4"/><circle cx="15.5" cy="9" r="1.3"/>',
  out: '<path d="M14 4h5v16h-5M4 12h10M10 8l4 4-4 4"/>',
  link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
  pin: '<path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7"/>',
  ring: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="4.5" r="1.8"/><circle cx="5.5" cy="16" r="1.8"/><circle cx="18.5" cy="16" r="1.8"/>',
  pen: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>',
  broom: '<path d="M20 4l-7.500 7.500M9.5 9.500l5 5M9.5 9.500c-2 .6-4 2-6 2.500l8.500 8.500c.5-2 1.900-4 2.500-6M6.500 15.500l2-2M9.5 18.500l2-2"/>',
  eraser: '<path d="M8 20 3.5 15.5 14 5l6 6-9 9zM9 10l6 6M8 20h12"/>',
  more: '<path d="M5 12h.1M12 12h.1M19 12h.1"/>',
  play: '<path d="M8 5l11 7-11 7z"/>',
  check: '<path d="M5 12.5 10 17.5 19.5 7"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  phone: '<path d="M7 3h10v18H7zM11 18h2"/>',
  door: '<path d="M6 21V4l9-1v18M4 21h16M15 5h3v16M12 12v.1"/>',
  group: '<circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M2.5 19a5.5 5.5 0 0 1 11 0M14 15a4.5 4.5 0 0 1 7.5 3.5"/>',
  cam: '<path d="M4 8h4l2-3h4l2 3h4v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  moon: '<path d="M19 14.500A8 8 0 0 1 9.5 5 8 8 0 1 0 19 14.500z"/>',
  lock: '<path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>',
  wifi: '<path d="M3 9.500a13 13 0 0 1 18 0M6.5 13.200a8 8 0 0 1 11 0M10 16.800a3 3 0 0 1 4 0M12 20v.1"/>',
  full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  zoomin: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 20.5 20.5M10.5 7.8v5.4M7.8 10.5h5.4"/>',
  zoomout: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 20.5 20.5M7.8 10.5h5.4"/>',
  redo: '<path d="M15 7l5 5-5 5M20 12H10a5 5 0 0 0 0 10"/>',
  arrow: '<path d="M5 19 19 5M10 5h9v9"/>',
  rect: '<path d="M4 6h16v12H4z"/>',
  circle: '<circle cx="12" cy="12" r="8"/>',
  angle: '<path d="M4 19h16M4 19 15 5M11 19a7 7 0 0 0-2.5-5.5"/>',
  marker: '<path d="M14 4l6 6-8 8H6v-6zM4 21h10"/>',
  note: '<path d="M5 4h14v10l-5 5H5zM14 19v-5h5"/>',
  text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
  laser: '<circle cx="8" cy="16" r="2.6" fill="currentColor"/><path d="M11.5 12.5 20 4M8 9.500v-2M3.500 11.500l1.400 1.400M1.500 16h2M12.500 16h2M8 20.500v2M11.200 19.200l1.300 1.300M4.800 19.200l-1.300 1.300"/>',
  pointer: '<path d="M6 4l12 8-5.5 1.200L10 19z"/>',
  screen: '<path d="M3 5h18v11H3zM8 20h8M12 16v4"/>',
  file: '<path d="M6 3h8l4 4v14H6zM14 3v4h4"/>',
  poll: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  clock: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2M10 2h4"/>',
  flag: '<path d="M6 21V4h12l-3 4 3 4H6"/>',
  cap: '<path d="M2 9l10-5 10 5-10 5zM6 11v5c3 2.5 9 2.5 12 0v-5M22 9v6"/>',
  apps: '<rect x="4" y="4" width="6.6" height="6.6" rx="1.8"/><rect x="4" y="13.4" width="6.6" height="6.6" rx="1.8"/><rect x="13.4" y="13.4" width="6.6" height="6.6" rx="1.8"/><path d="M16.7 3.6v6.800M13.3 7h6.8"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.600l2.1 2.100M16.3 16.300l2.1 2.100M18.4 5.600l-2.1 2.100M7.7 16.300l-2.1 2.1"/>',
  eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.5"/>',
  bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21h4"/>',
  micoff: '<path d="M9 9v2a3 3 0 0 0 4.5 2.600M15 11V6a3 3 0 0 0-5.7-1.300M5 11a7 7 0 0 0 11 5.700M19 11a7 7 0 0 1-.6 2.800M12 18v3M4 3l16 18"/>',
  chevL: '<path d="M15 5l-7 7 7 7"/>',
  chevR: '<path d="M9 5l7 7-7 7"/>',
  del: '<path d="M9 5h11v14H9l-6-7zM12 9.500l5 5M17 9.500l-5 5"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  swap: '<path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
  split: '<path d="M3 5h18v14H3zM12 5v14"/>',
  trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5"/>',
  hilite: '<path d="M9.500 14.500 6 18h5l1.500-1.500M9.500 14.500 17 6l4 4-8.500 6.500zM3 21.500h18"/>',
  minus: '<path d="M5 12h14"/>',
  move: '<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>',
  turn: '<path d="M20 12a8 8 0 1 1-2.6-5.9M20 3v5h-5"/>',
  shrink: '<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
  save: '<path d="M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6"/>',
} as const;

export type GlyphName = keyof typeof P;

export function Glyph({ name, size = 20, width = 2, className }: { name: GlyphName; size?: number; width?: number; className?: string }) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={width} strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" className={className} style={{ flex: "none", display: "block" }}
      dangerouslySetInnerHTML={{ __html: P[name] }}
    />
  );
}
