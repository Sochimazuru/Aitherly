"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle } from "@phosphor-icons/react";
import { cx, Provenance } from "@/components/ui";
import { Button, Field, Input, Textarea, useToast } from "@/components/ui/client";
import { api } from "@/lib/client/api";

export function OnboardingFlow({ ws, firstName, workspaceName, credits }: { ws: string; firstName: string; workspaceName: string; credits: number }) {
  const [step, setStep] = useState(0);
  const [f, setF] = useState({ workspaceName, name: "", tagline: "", problem: "", customer: "" });
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const toast = useToast();
  async function finish() {
    setBusy(true);
    try {
      const r = await api<{ projectId: string }>(`/api/v1/w/${ws}/onboarding`, { body: { workspaceName: f.workspaceName, venture: { name: f.name, tagline: f.tagline, problem: f.problem, customer: f.customer } } });
      router.push(`/w/${ws}/ventures/${r.projectId}`);
      router.refresh();
    } catch (e) { toast({ tone: "error", text: (e as Error).message }); setBusy(false); }
  }
  const steps = ["Your workspace", "Your idea", "How Aitherly works"];
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-8 py-6">
      <div className="flex flex-col gap-2 animate-enter">
        <span className="eyebrow">Welcome, {firstName}</span>
        <h1 className="text-3xl font-semibold tracking-tight">Let us set up your first venture</h1>
        <p className="text-sm text-muted">Three short steps. You start with {credits} demo credits on the Starter plan.</p>
      </div>
      <ol className="flex gap-2" aria-label="Progress">
        {steps.map((s, i) => <li key={s} className="flex flex-1 flex-col gap-1.5"><span className={cx("h-1 rounded-full transition-colors duration-300", i <= step ? "bg-spruce" : "bg-paper-2")} /><span className={cx("text-[12px]", i === step ? "text-ink" : "text-muted")}>{s}</span></li>)}
      </ol>
      <div key={step} className="card flex flex-col gap-4 p-5 animate-enter">
        {step === 0 && <Field label="Workspace name" hint="Usually your company or team"><Input value={f.workspaceName} onChange={(e) => setF({ ...f, workspaceName: e.target.value })} maxLength={80} data-testid="onb-workspace" /></Field>}
        {step === 1 && (
          <>
            <Field label="Venture name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={80} placeholder="Harbour Street Bakery" data-testid="onb-name" /></Field>
            <Field label="In one line, what is it?"><Input value={f.tagline} onChange={(e) => setF({ ...f, tagline: e.target.value })} maxLength={160} placeholder="Sourdough subscriptions delivered before 8am" data-testid="onb-tagline" /></Field>
            <Field label="What problem does it solve?"><Textarea value={f.problem} onChange={(e) => setF({ ...f, problem: e.target.value })} maxLength={2000} placeholder="Good bread is sold out by 9am and supermarkets only sell sliced loaves" data-testid="onb-problem" /></Field>
            <Field label="Who has this problem most?"><Input value={f.customer} onChange={(e) => setF({ ...f, customer: e.target.value })} maxLength={2000} placeholder="Households near the high street who work early shifts" data-testid="onb-customer" /></Field>
          </>
        )}
        {step === 2 && (
          <ul className="flex flex-col gap-3 text-sm text-ink-2">
            <li className="flex gap-3"><CheckCircle size={18} weight="fill" className="mt-0.5 shrink-0 text-spruce" />Founder Intelligence tests the idea: market view, simulated buyers, numbers and a business plan.</li>
            <li className="flex gap-3"><CheckCircle size={18} weight="fill" className="mt-0.5 shrink-0 text-spruce" />Design Studio drafts screens you can edit visually and export.</li>
            <li className="flex gap-3"><CheckCircle size={18} weight="fill" className="mt-0.5 shrink-0 text-spruce" />Agents work in the background. Anything consequential waits for your approval.</li>
            <li className="flex gap-3"><CheckCircle size={18} weight="fill" className="mt-0.5 shrink-0 text-spruce" />Growth publishes a waitlist page and drafts outreach you send yourself.</li>
            <li className="flex flex-wrap items-center gap-1.5 pt-2 text-[13px]">Every claim is labelled: <Provenance kind="verified" /><Provenance kind="assumption" /><Provenance kind="simulated" /><Provenance kind="ai_generated" /><Provenance kind="calculated" /></li>
          </ul>
        )}
        <div className="flex justify-between gap-2 pt-2">
          <Button variant="ghost" onClick={() => setStep(step - 1)} disabled={step === 0}>Back</Button>
          {step < 2 ? <Button variant="primary" onClick={() => setStep(step + 1)} disabled={step === 0 ? !f.workspaceName.trim() : !f.name.trim()} data-testid="onb-next">Continue<ArrowRight size={15} /></Button>
            : <Button variant="accent" onClick={finish} loading={busy} data-testid="onb-finish">Open my venture<ArrowRight size={15} /></Button>}
        </div>
      </div>
    </div>
  );
}
