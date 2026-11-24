"use client";
/**
 * Upload or link box. Uploads go straight from the browser to private storage through a one-path signed URL (Vercel
 * never handles the file), then a job is created; entitlement is checked and reserved on the server before it exists.
 * Link mode requires the rights attestation; the checkbox state is sent and stored on the job.
 */
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UploadCloudIcon, LinkIcon, FileVideoIcon } from "lucide-react";
import { Button } from "@/components/ui/client";
import { api } from "@/lib/client/api";
import { cx } from "@/components/ui";

const EXT = ["mp4", "mov", "mkv", "webm", "avi"];
type Mode = "blueprint" | "breakdown";

function put(url: string, file: File, headers: Record<string, string>, onProgress: (p: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v);
    x.setRequestHeader("content-type", file.type || "video/mp4");
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new Error("The upload was interrupted. Try again.")));
    x.onerror = () => reject(new Error("The upload was interrupted. Check your connection and try again."));
    x.send(file);
  });
}

export function UploadBox({ ws, canBlueprint, breakdownsLeft, creditsHint, maxMb }: { ws: string; canBlueprint: boolean; breakdownsLeft: number; creditsHint: string; maxMb: number }) {
  const MAX = maxMb * 1024 * 1024;
  const router = useRouter();
  const [tab, setTab] = useState<"upload" | "link">("upload");
  const [mode, setMode] = useState<Mode>(canBlueprint ? "blueprint" : "breakdown");
  const [file, setFile] = useState<File | null>(null);
  const [link, setLink] = useState("");
  const [attest, setAttest] = useState(false);
  const [drag, setDrag] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const pick = (f: File | undefined) => {
    setError(null);
    if (!f) return;
    const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
    if (!EXT.includes(ext)) return setError("Upload an mp4, mov, mkv, webm or avi file.");
    if (f.size > MAX) return setError(`That file is over ${maxMb} MB. Export it at 720p or trim it, then try again.`);
    setFile(f);
  };
  const blocked = mode === "blueprint" ? !canBlueprint : breakdownsLeft < 1;
  const ready = !busy && !blocked && (tab === "upload" ? !!file : !!link.trim() && attest);

  async function start() {
    setBusy(true); setError(null);
    try {
      let job: { jobId: string };
      if (tab === "upload" && file) {
        const up = await api<{ videoId: string; upload: { url: string; headers: Record<string, string> } }>(`/api/v1/w/${ws}/blueprint/uploads`, { body: { filename: file.name, size: file.size } });
        setProgress(0);
        await put(up.upload.url, file, up.upload.headers, setProgress);
        job = await api(`/api/v1/w/${ws}/blueprint/jobs`, { body: { mode, videoId: up.videoId } });
      } else {
        job = await api(`/api/v1/w/${ws}/blueprint/jobs`, { body: { mode, link: link.trim(), attestation: attest } });
      }
      router.push(`/dashboard/jobs/${job.jobId}`);
    } catch (e) {
      setError((e as Error).message || "That one didn't make it. Upload the file directly and we'll take it from here.");
      setProgress(null); setBusy(false);
    }
  }

  return (
    <section className="card flex flex-col gap-5 p-5 sm:p-6" data-testid="upload-box" aria-label="Upload or link a video">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Source" className="inline-flex rounded-lg border border-line p-0.5">
          {(["upload", "link"] as const).map((t) => (
            <button key={t} role="tab" type="button" aria-selected={tab === t} onClick={() => { setTab(t); setError(null); }}
              className={cx("flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-colors", tab === t ? "bg-surface-2 text-ink" : "text-muted hover:text-ink")}>
              {t === "upload" ? <UploadCloudIcon className="size-4" aria-hidden /> : <LinkIcon className="size-4" aria-hidden />}{t === "upload" ? "Upload a file" : "Paste a link"}
            </button>
          ))}
        </div>
      </div>

      <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-2" aria-label="What to make">
        {([["breakdown", "Free breakdown", ["Every shot, timed to the cut", "A frame from each shot", "2 free a month"]],
           ["blueprint", "Full blueprint · 1 credit", ["Everything in the breakdown", "Character, first-frame and motion prompts for your tool", "Retake warnings, edit and voice notes", "Step-by-step guide to make it"]]] as const).map(([m, label, points]) => (
          <label key={m} className={cx("flex cursor-pointer flex-col gap-1.5 rounded-xl border p-3.5 transition-colors [overflow-wrap:anywhere]", mode === m ? "border-spruce bg-spruce/10" : "border-line hover:border-line-strong")} data-testid={`mode-card-${m}`}>
            <span className="flex items-center gap-2"><input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setMode(m)} className="accent-[var(--color-spruce,#6fb59a)]" data-testid={`mode-${m}`} />
              <span className={cx("text-[14px] font-semibold", mode === m ? "text-spruce-ink" : "text-ink")}>{label}</span></span>
            <ul className="list-disc pl-6 text-[13px] text-ink-2">{points.map((x) => <li key={x}>{x}</li>)}</ul>
          </label>
        ))}
      </fieldset>

      {tab === "upload" ? (
        <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files?.[0]); }}
          className={cx("flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed px-6 py-12 text-center transition-colors", drag ? "border-spruce bg-spruce/5" : "border-line-strong")}>
          {file ? <FileVideoIcon className="size-8 text-spruce" aria-hidden /> : <UploadCloudIcon className="size-8 text-faint" aria-hidden />}
          <p className="text-[15px] font-medium text-ink">{file ? file.name : "Drop the video you admire. Leave with the plan behind it."}</p>
          <p className="caption">{file ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : `mp4, mov, mkv, webm or avi · up to ${maxMb} MB · 1 to 20 minutes`}</p>
          <input ref={input} type="file" accept=".mp4,.mov,.mkv,.webm,.avi,video/*" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} data-testid="file-input" aria-label="Choose a video file" />
          <Button variant="secondary" size="sm" onClick={() => input.current?.click()}>{file ? "Choose another file" : "Choose a file"}</Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5"><span className="text-[13px] font-medium text-ink">TikTok or Facebook link</span>
            <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="A TikTok video, or a Facebook Reel or video" inputMode="url" data-testid="link-input"
              className="h-10 rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-faint focus:border-spruce focus:outline-none focus:ring-2 focus:ring-spruce/20" /></label>
          <p className="caption" data-testid="youtube-note">YouTube links aren&apos;t available yet: download the video and upload the file instead.</p>
          <label className="flex items-start gap-3 text-[13px] text-ink-2">
            <input type="checkbox" className="mt-0.5 size-4 shrink-0" checked={attest} onChange={(e) => setAttest(e.target.checked)} data-testid="attestation" />
            <span>I own this video or have the right to analyze it. The video is analyzed and deleted; it is never re-hosted. See the <Link href="/legal/acceptable-use" className="underline underline-offset-4" target="_blank">Acceptable Use Policy</Link>.</span>
          </label>
        </div>
      )}

      {progress !== null && <div className="flex flex-col gap-1.5" aria-live="polite"><div className="h-1.5 overflow-hidden rounded-full bg-paper-2"><div className="h-full rounded-full bg-spruce transition-[width]" style={{ width: `${progress}%` }} /></div><span className="caption">Uploading… {progress}%</span></div>}
      {blocked && <p className="rounded-lg border border-amber/30 bg-amber-soft px-3 py-2 text-[13px] text-ink-2" data-testid="cap-reached">
        {mode === "blueprint" ? <>You&apos;ve used this month&apos;s blueprints. Grab credits — they never expire. <Link href="/dashboard/billing" className="font-medium text-ink underline underline-offset-4">Get credits</Link></>
          : <>You&apos;ve used this month&apos;s 2 free breakdowns. <Link href="/dashboard/billing" className="font-medium text-ink underline underline-offset-4">Get a full blueprint</Link></>}
      </p>}
      {error && <p className="text-[13px] text-danger" role="alert" data-testid="upload-error">{error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="caption">{mode === "blueprint" ? creditsHint : `${breakdownsLeft} free breakdown${breakdownsLeft === 1 ? "" : "s"} left this month · shot-by-shot report, no AI blueprint`}</span>
        <Button variant="primary" celebrate="Let's make it happen!" onClick={start} loading={busy} disabled={!ready} data-testid="start-blueprint">{mode === "blueprint" ? "Start blueprinting" : "Start breakdown"}</Button>
      </div>
    </section>
  );
}
