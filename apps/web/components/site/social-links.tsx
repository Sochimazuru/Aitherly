import { cx } from "@/components/ui";
import { SOCIAL } from "./nav-data";

/**
 * Brand marks, monochrome (currentColor):
 *  - X and Instagram: official marks as published by Simple Icons (CC0), simple-icons 16.37.0.
 *  - LinkedIn: the "in" mark from Phosphor Icons 2.1.10 (MIT), the icon library this site already
 *    uses; Simple Icons no longer carries LinkedIn's mark.
 */
const MARKS: Record<(typeof SOCIAL)[number]["id"], { viewBox: string; d: string }> = {
  x: { viewBox: "0 0 24 24", d: "M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z" },
  instagram: { viewBox: "0 0 24 24", d: "M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077" },
  linkedin: { viewBox: "0 0 256 256", d: "M216,24H40A16,16,0,0,0,24,40V216a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V40A16,16,0,0,0,216,24ZM96,176a8,8,0,0,1-16,0V112a8,8,0,0,1,16,0ZM88,96a12,12,0,1,1,12-12A12,12,0,0,1,88,96Zm96,80a8,8,0,0,1-16,0V140a20,20,0,0,0-40,0v36a8,8,0,0,1-16,0V112a8,8,0,0,1,15.79-1.78A36,36,0,0,1,184,140Z" },
};

export function SocialMark({ id, size = 18 }: { id: (typeof SOCIAL)[number]["id"]; size?: number }) {
  const m = MARKS[id];
  // LinkedIn's mark fills its square edge to edge; scale it to match the optical size of the others.
  const s = id === "linkedin" ? Math.round(size * 1.18) : size;
  return <svg width={s} height={s} viewBox={m.viewBox} fill="currentColor" aria-hidden="true" focusable="false"><path d={m.d} /></svg>;
}

const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-paper";

/** Icon-only row (footer). Each link names its destination for screen readers. */
export function SocialIcons({ className }: { className?: string }) {
  return (
    <ul className={cx("flex items-center gap-1.5", className)} aria-label="Aitherly on social media">
      {SOCIAL.map((s) => (
        <li key={s.id}>
          <a href={s.href} target="_blank" rel="noopener noreferrer" aria-label={`Aitherly on ${s.name} (opens in a new tab)`} data-testid={`social-${s.id}`}
            className={cx("flex size-10 items-center justify-center rounded-full text-white/60 transition-[color,background-color,transform] duration-200 ease-out hover:bg-white/[0.07] hover:text-white active:scale-95 motion-reduce:transition-none", focus)}>
            <SocialMark id={s.id} />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Labelled list (About, Contact): mark, network and handle. */
export function SocialList({ className }: { className?: string }) {
  return (
    <ul className={cx("flex flex-col gap-2 sm:flex-row sm:flex-wrap", className)} aria-label="Aitherly on social media">
      {SOCIAL.map((s) => (
        <li key={s.id}>
          <a href={s.href} target="_blank" rel="noopener noreferrer" aria-label={`Aitherly on ${s.name}, ${s.handle} (opens in a new tab)`}
            className={cx("group flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3 text-[14px] text-white/80 transition-[border-color,background-color,color] duration-200 hover:border-white/20 hover:bg-white/[0.05] hover:text-white motion-reduce:transition-none", focus)}>
            <span className="text-white/70 transition-colors group-hover:text-white"><SocialMark id={s.id} size={18} /></span>
            <span className="flex flex-col leading-tight"><span className="font-medium">{s.name}</span><span className="text-[12.5px] text-white/50">{s.handle}</span></span>
          </a>
        </li>
      ))}
    </ul>
  );
}
