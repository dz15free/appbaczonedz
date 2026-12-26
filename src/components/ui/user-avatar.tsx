"use client";

import { useState } from "react";

interface Props {
  name: string;
  avatarUrl?: string | null;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}

const SIZES = {
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-14 w-14 text-lg",
  xl: "h-20 w-20 text-3xl",
};

export function UserAvatar({ name, avatarUrl, size = "md", className = "" }: Props) {
  const dim = SIZES[size];
  const [broken, setBroken] = useState<string | null>(null);   // رابط لم يفتح: الحرف الأوّل بدل مربّع مكسور
  if (avatarUrl && avatarUrl !== broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarUrl}
        alt={name}
        loading="lazy"
        decoding="async"
        onError={() => setBroken(avatarUrl)}
        className={`${dim} shrink-0 rounded-full object-cover ${className}`}
      />
    );
  }
  return (
    <span className={`${dim} grid shrink-0 place-items-center rounded-full bg-gradient-primary font-extrabold text-white ${className}`}>
      {(name || "ط").charAt(0)}
    </span>
  );
}
