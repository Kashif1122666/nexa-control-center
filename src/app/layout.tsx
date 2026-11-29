import type { Metadata } from "next";

import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

export const metadata: Metadata = {
  title: "Nexa Control Center | AI Company Operating System",
  description:
    "Nexa Labs internal control center and client portal for AI-operated digital services.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
    >
      <body className="min-h-full bg-[#09090b] text-white">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
