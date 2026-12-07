import {
  Bot,
  FileText,
  GitCompareArrows,
  LayoutDashboard,
  Settings,
  type LucideIcon,
  Users,
  Wallet,
  BarChart3,
} from "lucide-react";

export const siteConfig = {
  name: "LedgerPilot AI",
  tagline: "Know where your money is. Know what needs attention.",
  hackathon: "Zura Hack 2026",
};

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  group: "Workspace" | "Intelligence" | "Account";
}

export const navItems: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, group: "Workspace" },
  { href: "/invoices", label: "Invoices", icon: FileText, group: "Workspace" },
  { href: "/customers", label: "Customers", icon: Users, group: "Workspace" },
  { href: "/payments", label: "Payments", icon: Wallet, group: "Workspace" },
  { href: "/reconciliation", label: "Reconciliation", icon: GitCompareArrows, group: "Intelligence" },
  { href: "/finance-agent", label: "Finance Agent", icon: Bot, group: "Intelligence" },
  { href: "/reports", label: "Reports", icon: BarChart3, group: "Intelligence" },
  { href: "/settings", label: "Settings", icon: Settings, group: "Account" },
];
