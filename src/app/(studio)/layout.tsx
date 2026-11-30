import { cookies } from "next/headers";
import { BooksProvider } from "@/components/books-context";
import { Shell } from "@/components/shell";

export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  const collapsed = jar.get("ww_sidebar")?.value === "collapsed";
  return (
    <BooksProvider>
      <Shell initialCollapsed={collapsed}>{children}</Shell>
    </BooksProvider>
  );
}
