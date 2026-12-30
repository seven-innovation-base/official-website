"use client";

import { useState } from "react";

/** 成员头像：加载失败时退回姓名首字，避免破图 */
export default function MemberAvatar({ src, name }: { src?: string; name: string }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-mist text-2xl font-bold text-primary">
        {name.charAt(0)}
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={name}
      width={64}
      height={64}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className="h-16 w-16 shrink-0 rounded-full object-cover ring-2 ring-mist transition group-hover:ring-primary/30"
    />
  );
}
