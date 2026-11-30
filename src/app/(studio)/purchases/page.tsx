import type { Metadata } from "next";
import { PurchasesView } from "@/components/views/ledgers";

export const metadata: Metadata = { title: "Purchases" };

export default function Page() {
  return <PurchasesView />;
}
