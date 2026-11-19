import { ToastProvider } from "@/components/ui/client";

/** Toasts load only where the app needs them, not on the public site. */
export default function Toasts({ children }: { children: React.ReactNode }) {
  return <ToastProvider>{children}</ToastProvider>;
}
