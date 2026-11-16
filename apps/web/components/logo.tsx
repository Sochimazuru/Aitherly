import type React from "react";
import { Logo as AitherlyLogo } from "@/components/ui";

/** The real Aitherly gauge mark (used wherever the Efferd blocks expect `Logo` / `LogoIcon`). */
export const LogoIcon = ({ className }: { className?: string }) => <AitherlyLogo size={20} withWord={false} className={className} />;

export const Logo = ({ className, size = 22 }: { className?: string; size?: number } & React.HTMLAttributes<HTMLSpanElement>) => (
  <AitherlyLogo size={size} className={className} />
);
