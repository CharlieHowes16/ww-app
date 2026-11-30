import type { Metadata } from "next";
import { BooksView } from "@/components/views/ledgers";

export const metadata: Metadata = { title: "Books" };

export default function Page() {
  return <BooksView />;
}
