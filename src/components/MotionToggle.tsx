import { Pause, Play } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { setMotionPaused, useMotion } from "@/lib/motion";
import { IconButton } from "@/components/portal-kit";

export function MotionToggle() {
  const { pick } = useLanguage();
  const moving = useMotion();
  return (
    <IconButton
      label={moving ? pick("Pause animations", "Dừng chuyển động") : pick("Play animations", "Bật chuyển động")}
      icon={moving ? Pause : Play}
      onClick={() => setMotionPaused(moving)}
    />
  );
}
