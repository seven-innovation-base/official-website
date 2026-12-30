import type { Metadata } from "next";
import Viewer from "./Viewer";

export const metadata: Metadata = {
  title: { absolute: "GPT 白龙娘 V2 · 星光礼服" },
  description: "原案 ZipZipPipe · 同人三维角色，仅供本地预览",
  robots: { index: false, follow: false },
  openGraph: null,
  keywords: null,
};

export default function Page() {
  return <Viewer />;
}
