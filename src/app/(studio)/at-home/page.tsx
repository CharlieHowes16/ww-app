import type { Metadata } from "next";
import { AtHomeView } from "@/components/views/at-home";

export const metadata: Metadata = { title: "At home" };

export default function Page() {
  return <AtHomeView />;
}
