import type { Metadata } from "next";
import { ThemeProvider } from "@/components/layout/ThemeProvider";
import { GeminiHelpChat } from "@/components/assistant/GeminiHelpChat";
import "./globals.css";

export const metadata: Metadata = {
  title: "BriefReady — Turn Unclear Requests Into Verified Project Briefs",
  description:
    "Evidence-first AI project brief review, live zero-account client clarification, and Scope Shield protection.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <ThemeProvider>
          {children}
          <GeminiHelpChat />
        </ThemeProvider>
      </body>
    </html>
  );
}
