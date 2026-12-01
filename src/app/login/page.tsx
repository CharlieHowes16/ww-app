import { cookies } from "next/headers";
import { LoginForm } from "@/components/login-form";

export default async function LoginPage() {
  const jar = await cookies();
  const theme = jar.get("ww_theme")?.value === "dark" ? "dark" : "light";
  return <LoginForm initialTheme={theme} />;
}
