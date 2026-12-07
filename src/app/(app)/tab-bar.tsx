"use client";

import { House, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

// Matches, Umpiring and Me join this bar when their specs ship.
const TABS = [
  { href: "/home", label: "Home", Icon: House },
  { href: "/team", label: "Team", Icon: Users },
] as const;

export function TabBar() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 border-t bg-card pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto flex max-w-sm">
        {TABS.map(({ href, label, Icon }) => {
          const current = pathname === href;
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-1 text-xs font-medium ${
                  current ? "text-primary" : "text-muted-foreground"
                }`}
              >
                <Icon aria-hidden className="size-6" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
