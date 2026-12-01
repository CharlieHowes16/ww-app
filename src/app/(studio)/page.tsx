import type { Metadata } from "next";
import { HomeView } from "@/components/views/home";

export const metadata: Metadata = { title: "Home" };

export default function Page() {
  return <HomeView />;
}
