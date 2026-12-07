"use client";

import { Brain, LayoutDashboard, Radar, Send } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/discovery", label: "Discovery", icon: Radar },
  { href: "/leads", label: "Lead Intelligence", icon: Brain },
  { href: "/outreach", label: "Outreach", icon: Send },
] as const;

export function NavLinks() {
  const pathname = usePathname();
  return (
    <ul className="flex flex-wrap items-center gap-1">
      {links.map(({ href, label, icon: Icon }) => {
        const current =
          pathname === href ||
          pathname.startsWith(`${href}/`) ||
          (href === "/leads" && pathname.startsWith("/businesses/"));
        return (
          <li key={href}>
            <Link
              href={href}
              aria-current={current ? "page" : undefined}
              className="text-muted-foreground hover:bg-muted hover:text-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground focus-visible:ring-ring/50 inline-flex items-center gap-1 rounded-lg px-1.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 sm:gap-2 sm:px-3"
            >
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
