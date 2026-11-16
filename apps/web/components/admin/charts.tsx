"use client";
/** Charts for the admin console (Efferd dashboard-2 gradient bars). They only ever receive real series from the server. */
import type * as React from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";

function GradientBar(props: React.SVGProps<SVGRectElement> & { index?: number; dataKey?: string | number }) {
  const { fill, x = 0, y = 0, width = 0, height = 0, dataKey = "v", index = 0 } = props;
  const gid = `admin-bar-${String(dataKey)}-${index}`;
  return (
    <>
      <rect fill={`url(#${gid})`} height={height} stroke="none" width={width} x={x} y={y} />
      <rect fill={fill} height={Number(height) > 0 ? 2 : 0} stroke="none" width={width} x={x} y={y} />
      <defs><linearGradient id={gid} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={fill} stopOpacity={0.55} /><stop offset="100%" stopColor={fill} stopOpacity={0.02} /></linearGradient></defs>
    </>
  );
}

export interface Series { key: string; label: string; color?: string }
type Fmt = "int" | "usdCents" | "usdMicros";
const formatters: Record<Fmt, (n: number) => string> = {
  int: (n) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(n),
  usdCents: (n) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n / 100),
  usdMicros: (n) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(n / 1e6),
};
const tick = (d: string, days: number) => {
  const date = new Date(`${d.slice(0, 10)}T12:00:00`);
  return days <= 7 ? date.toLocaleDateString("en-US", { weekday: "short" }) : date.toLocaleDateString("en-US", { day: "numeric", month: "short" });
};

export function TrendBars({ data, series, xKey = "day", days = 30, format = "int", height = 240 }: { data: Record<string, unknown>[]; series: Series[]; xKey?: string; days?: number; format?: Fmt; height?: number }) {
  const config = Object.fromEntries(series.map((s, i) => [s.key, { label: s.label, color: s.color ?? `var(--chart-${(i % 5) + 1})` }])) satisfies ChartConfig;
  const f = formatters[format];
  return (
    <ChartContainer className="aspect-auto w-full" style={{ height }} config={config}>
      <BarChart accessibilityLayer data={data} margin={{ left: 0, right: 0, top: 8 }}>
        <CartesianGrid vertical={false} strokeOpacity={0.08} />
        <XAxis axisLine={false} dataKey={xKey} tickLine={false} tickMargin={8} minTickGap={16} tickFormatter={(v) => tick(String(v), days)} />
        <YAxis axisLine={false} tickLine={false} width={48} tickFormatter={(v) => f(Number(v))} allowDecimals={false} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent labelFormatter={(v) => tick(String(v), 30)} formatter={(v, name) => <span className="flex w-full justify-between gap-4"><span className="text-muted-foreground">{config[String(name)]?.label ?? String(name)}</span><span className="font-mono tabular-nums">{f(Number(v))}</span></span>} />} />
        {series.map((s) => <Bar key={s.key} dataKey={s.key} fill={`var(--color-${s.key})`} shape={<GradientBar />} stackId={series.length > 1 ? "a" : undefined} />)}
      </BarChart>
    </ChartContainer>
  );
}

export function TrendArea({ data, series, xKey = "day", days = 30, format = "int", height = 240 }: { data: Record<string, unknown>[]; series: Series[]; xKey?: string; days?: number; format?: Fmt; height?: number }) {
  const config = Object.fromEntries(series.map((s, i) => [s.key, { label: s.label, color: s.color ?? `var(--chart-${(i % 5) + 1})` }])) satisfies ChartConfig;
  const f = formatters[format];
  return (
    <ChartContainer className="aspect-auto w-full" style={{ height }} config={config}>
      <AreaChart accessibilityLayer data={data} margin={{ left: 0, right: 0, top: 8 }}>
        <defs>{series.map((s) => <linearGradient key={s.key} id={`admin-area-${s.key}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={`var(--color-${s.key})`} stopOpacity={0.35} /><stop offset="100%" stopColor={`var(--color-${s.key})`} stopOpacity={0} /></linearGradient>)}</defs>
        <CartesianGrid vertical={false} strokeOpacity={0.08} />
        <XAxis axisLine={false} dataKey={xKey} tickLine={false} tickMargin={8} minTickGap={16} tickFormatter={(v) => tick(String(v), days)} />
        <YAxis axisLine={false} tickLine={false} width={48} tickFormatter={(v) => f(Number(v))} allowDecimals={false} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent labelFormatter={(v) => tick(String(v), 30)} />} />
        {series.map((s) => <Area key={s.key} dataKey={s.key} type="monotone" stroke={`var(--color-${s.key})`} strokeWidth={1.5} fill={`url(#admin-area-${s.key})`} />)}
      </AreaChart>
    </ChartContainer>
  );
}
