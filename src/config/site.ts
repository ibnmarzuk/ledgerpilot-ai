import {
  MessageSquare,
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
  group: "Workspace" | "Money" | "Account";
}

export const navItems: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, group: "Workspace" },
  { href: "/invoices", label: "Invoices", icon: FileText, group: "Workspace" },
  { href: "/customers", label: "Customers", icon: Users, group: "Workspace" },
  { href: "/payments", label: "Payments", icon: Wallet, group: "Workspace" },
  { href: "/reconciliation", label: "Match payments", icon: GitCompareArrows, group: "Money" },
  { href: "/finance-agent", label: "Assistant", icon: MessageSquare, group: "Money" },
  { href: "/reports", label: "Reports", icon: BarChart3, group: "Money" },
  { href: "/settings", label: "Settings", icon: Settings, group: "Account" },
];
