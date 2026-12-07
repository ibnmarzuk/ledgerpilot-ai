import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { ClerkProvider } from "@clerk/nextjs";
import "./globals.css";
import { authConfigured } from "@/server/session";

export const metadata: Metadata = {
  title: { default: "LedgerPilot AI", template: "%s · LedgerPilot AI" },
  description: "Know where your money is. Know what needs attention. AI-powered financial operations for small businesses.",
  applicationName: "LedgerPilot AI",
};

export const viewport: Viewport = {
  themeColor: "#f4f3ec",
  colorScheme: "light",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const page = (
    <html lang="en" className={`theme-light ${GeistSans.variable} ${GeistMono.variable}`}>
      <body>{children}</body>
    </html>
  );
  // Clerk wraps the app only when keys exist, so a keyless deployment is unchanged.
  if (!authConfigured()) return page;
  return (
    <ClerkProvider
      afterSignOutUrl="/"
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      appearance={{ variables: { colorPrimary: "#0e2a1c", colorBackground: "#ffffff", colorForeground: "#0e1e16", borderRadius: "0.75rem" } }}
    >
      {page}
    </ClerkProvider>
  );
}
