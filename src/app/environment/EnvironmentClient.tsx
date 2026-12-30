"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";

import { preloadAvatarBytes } from "./avatarBytes";

// three.js 场景较大，按需加载，先渲染轻量占位
const Tour = dynamic(() => import("./Tour"), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-screen items-center justify-center bg-[#0b1c2c] text-sm text-white/70">
      正在加载基地环境…
    </div>
  ),
});

export default function EnvironmentClient() {
  // 进入页面就并行下载默认角色模型，不等 Tour chunk 和房间初始化
  useEffect(() => {
    void preloadAvatarBytes("chibi").catch(() => {});
  }, []);

  return <Tour />;
}
