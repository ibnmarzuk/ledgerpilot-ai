import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { ClerkProvider } from "@clerk/nextjs";
import { dark } from "@clerk/themes";
import "./globals.css";
import { authConfigured } from "@/server/session";

export const metadata: Metadata = {
  title: { default: "LedgerPilot AI", template: "%s · LedgerPilot AI" },
  description: "Know where your money is. Know what needs attention. AI-powered financial operations for small businesses.",
  applicationName: "LedgerPilot AI",
};

export const viewport: Viewport = {
  themeColor: "#0a0b0a",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const page = (
    <html lang="en" className={`dark ${GeistSans.variable} ${GeistMono.variable}`}>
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
      appearance={{ theme: dark, variables: { colorPrimary: "#c6ff3d", colorBackground: "#121412" } }}
    >
      {page}
    </ClerkProvider>
  );
}
