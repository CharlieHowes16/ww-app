import type { Metadata } from "next";
import { BudgetView } from "@/components/views/ledgers";

export const metadata: Metadata = { title: "Budget" };

export default function Page() {
  return <BudgetView />;
}
