import type { Metadata } from "next";
import { cookies } from "next/headers";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ibrahim Workstation",
  description: "Project, daily work, and developer performance management.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const initialTheme = (await cookies()).get("theme")?.value === "dark" ? "dark" : "light";

  return (
    <html className={initialTheme === "dark" ? "dark" : undefined} lang="en" suppressHydrationWarning>
      <body><ThemeProvider initialTheme={initialTheme}>{children}</ThemeProvider></body>
    </html>
  );
}
