import { CircleUser, LogOut } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { getRoleCopy } from "@/lib/roleTheme";
import type { PortalProfile } from "@/types";
import { Badge } from "@/components/portal-kit";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function AccountMenu({
  profile,
  onSignOut,
}: {
  profile: PortalProfile;
  onSignOut: () => void;
}) {
  const { lang, pick } = useLanguage();
  const [open, setOpen] = useState(false);
  const name = profile.full_name || profile.email;
  const role = getRoleCopy(profile.role, lang).label;

  return (
    <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={pick(`Account: ${name}, ${role}`, `Tài khoản: ${name}, ${role}`)}
          title={pick("Account", "Tài khoản")}
        >
          <CircleUser className="h-4 w-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <AnimatePresence>
        {open && (
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel>
              <span className="flex items-center justify-between gap-3">
                <span className="truncate text-sm font-semibold">{name}</span>
                <Badge>{role}</Badge>
              </span>
              <span className="mt-1 block text-[13px] break-all text-faint">{profile.email}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onSignOut}>
              <LogOut className="h-4 w-4 text-soft" aria-hidden="true" />
              {pick("Sign out", "Đăng xuất")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        )}
      </AnimatePresence>
    </DropdownMenu>
  );
}
