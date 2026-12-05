import type { Metadata } from "next";
import { BuyCheckView } from "@/components/views/buy-check";

export const metadata: Metadata = { title: "Buy Check" };

export default function Page() {
  return <BuyCheckView />;
}
