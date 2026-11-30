import type { Metadata } from "next";
import { SalesView } from "@/components/views/ledgers";

export const metadata: Metadata = { title: "Sales" };

export default function Page() {
  return <SalesView />;
}
