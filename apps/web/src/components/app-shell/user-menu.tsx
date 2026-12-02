import { LogOut } from "lucide-react";

import { Button } from "@/components/ui/button";
import { logout } from "@/features/auth/server/actions";

function initials(name: string) {
  const parts = name
    .replace(/\(.*?\)/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return (
    parts.length > 1 ? `${parts[0]![0]}${parts.at(-1)![0]}` : (parts[0] ?? "?").slice(0, 2)
  ).toUpperCase();
}

export function UserMenu({ displayName }: { displayName: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="hidden items-center gap-2 sm:inline-flex">
        <span
          aria-hidden="true"
          className="bg-brand-soft text-brand inline-flex size-8 items-center justify-center rounded-full text-xs font-semibold"
        >
          {initials(displayName)}
        </span>
        <span className="max-w-40 truncate text-sm font-medium">{displayName}</span>
      </span>
      <form action={logout}>
        <Button type="submit" variant="outline" size="sm">
          <LogOut aria-hidden="true" />
          Sign out
        </Button>
      </form>
    </div>
  );
}
