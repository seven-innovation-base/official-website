"use client";

import { useEffect, useRef } from "react";
import { mount } from "./studio";
import "./studio.css";

export default function Viewer() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => mount(host.current!), []);
  return (
    <div ref={host} className="starlit">
      <noscript>请启用 JavaScript 浏览三维角色。</noscript>
    </div>
  );
}
