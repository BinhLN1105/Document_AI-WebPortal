import { Languages } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { useLanguage, type Language } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const OPTIONS: Array<{ id: Language; name: string }> = [
  { id: "vi", name: "Tiếng Việt" },
  { id: "en", name: "English" },
];

export function LanguageSwitcher() {
  const { lang, setLang, pick } = useLanguage();
  const [open, setOpen] = useState(false);
  const current = OPTIONS.find((o) => o.id === lang)?.name ?? lang;

  return (
    <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={pick(`Language: ${current}`, `Ngôn ngữ: ${current}`)}
          title={pick("Language", "Ngôn ngữ")}
        >
          <Languages className="h-4 w-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <AnimatePresence>
        {open && (
          <DropdownMenuContent align="end" className="min-w-44">
            <DropdownMenuRadioGroup value={lang} onValueChange={(next) => setLang(next as Language)}>
              {OPTIONS.map((o) => (
                <DropdownMenuRadioItem key={o.id} value={o.id} lang={o.id}>
                  {o.name}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        )}
      </AnimatePresence>
    </DropdownMenu>
  );
}
