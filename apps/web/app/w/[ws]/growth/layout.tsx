import { GrowthTabs } from "./growth-tabs";

export default function GrowthLayout({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col gap-6"><GrowthTabs />{children}</div>;
}
