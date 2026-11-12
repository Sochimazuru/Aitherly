(globalThis.TURBOPACK || (globalThis.TURBOPACK = [])).push([
  "object" == typeof document ? document.currentScript : void 0,
  456420,
  (e) => {
    "use strict";
    var t = e.i(271645);
    let r = (...e) =>
        e
          .filter((e, t, r) => !!e && "" !== e.trim() && r.indexOf(e) === t)
          .join(" ")
          .trim(),
      a = (e) => {
        let t = e.replace(/^([A-Z])|[\s-_]+(\w)/g, (e, t, r) =>
          r ? r.toUpperCase() : t.toLowerCase(),
        );
        return t.charAt(0).toUpperCase() + t.slice(1);
      };
    var n = {
      xmlns: "http://www.w3.org/2000/svg",
      width: 24,
      height: 24,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 2,
      strokeLinecap: "round",
      strokeLinejoin: "round",
    };
    let i = (0, t.createContext)({}),
      s = (0, t.forwardRef)(
        (
          {
            color: e,
            size: a,
            strokeWidth: s,
            absoluteStrokeWidth: l,
            className: o = "",
            children: d,
            iconNode: u,
            ...c
          },
          h,
        ) => {
          let {
              size: f = 24,
              strokeWidth: p = 2,
              absoluteStrokeWidth: g = !1,
              color: m = "currentColor",
              className: x = "",
            } = (0, t.useContext)(i) ?? {},
            y = (l ?? g) ? (24 * Number(s ?? p)) / Number(a ?? f) : (s ?? p);
          return (0, t.createElement)(
            "svg",
            {
              ref: h,
              ...n,
              width: a ?? f ?? n.width,
              height: a ?? f ?? n.height,
              stroke: e ?? m,
              strokeWidth: y,
              className: r("lucide", x, o),
              ...(!d &&
                !((e) => {
                  for (let t in e)
                    if (t.startsWith("aria-") || "role" === t || "title" === t)
                      return !0;
                  return !1;
                })(c) && { "aria-hidden": "true" }),
              ...c,
            },
            [
              ...u.map(([e, r]) => (0, t.createElement)(e, r)),
              ...(Array.isArray(d) ? d : [d]),
            ],
          );
        },
      );
    e.s(
      [
        "default",
        0,
        (e, n) => {
          let i = (0, t.forwardRef)(({ className: i, ...l }, o) =>
            (0, t.createElement)(s, {
              ref: o,
              iconNode: n,
              className: r(
                `lucide-${a(e)
                  .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
                  .toLowerCase()}`,
                `lucide-${e}`,
                i,
              ),
              ...l,
            }),
          );
          return (i.displayName = a(e)), i;
        },
      ],
      456420,
    );
  },
  682310,
  (e) => {
    "use strict";
    let t = {
        generate: "We couldn't finish building your website. Please try again.",
        save: "Your site was built but couldn't be saved. Please try regenerating.",
        edit: "We couldn't apply that edit. Please try again.",
        enhance: "We couldn't polish the content right now. Please try again.",
        upload: "That upload didn't go through. Please try again.",
        scrape:
          "We couldn't read that link. Double-check the URL, or enter the details manually.",
        domain: "We couldn't update your domain settings. Please try again.",
        load: "We couldn't load this right now. Please refresh and try again.",
        leads: "We couldn't load your leads right now. Please try again.",
        auth: "We couldn't sign you in. Please try again.",
        generic: "Something went wrong. Please try again in a moment.",
      },
      r = {
        generate:
          "This is taking longer than usual. Please try again with a shorter business name or fewer details to help it finish in time.",
        edit: "That edit took too long. Please try again.",
        enhance: "That took too long. Please try again.",
      };
    class a extends Error {
      status;
      data;
      constructor(e, t) {
        super("string" == typeof t?.error ? t.error : `HTTP ${e}`),
          (this.name = "HttpError"),
          (this.status = e),
          (this.data = t);
      }
    }
    async function n(e) {
      let t = "";
      try {
        t = await e.text();
      } catch {
        return { __nonJson: !0 };
      }
      if (!t) return {};
      try {
        return JSON.parse(t);
      } catch {
        return { __nonJson: !0 };
      }
    }
    e.s([
      "HttpError",
      0,
      a,
      "friendlyError",
      0,
      function (e, n) {
        let i = t[e] ?? t.generic;
        if (n instanceof a) {
          var s;
          let { status: t, data: a } = n;
          return a?.__nonJson || 502 === t || 504 === t || 408 === t
            ? (r[e] ?? i)
            : 500 !== t &&
                "string" == typeof (s = a?.error) &&
                s.trim().length > 0 &&
                /\s/.test(s.trim())
              ? a.error
              : i;
        }
        let l = n?.name,
          o = String(n?.message ?? "");
        return "AbortError" === l ||
          /abort|timed out|timeout|took too long|too long/i.test(o)
          ? (r[e] ?? i)
          : i;
      },
      "safeJson",
      0,
      n,
    ]);
  },
  818581,
  (e, t, r) => {
    "use strict";
    Object.defineProperty(r, "__esModule", { value: !0 }),
      Object.defineProperty(r, "useMergedRef", {
        enumerable: !0,
        get: function () {
          return n;
        },
      });
    let a = e.r(271645);
    function n(e, t) {
      let r = (0, a.useRef)(null),
        n = (0, a.useRef)(null);
      return (0, a.useCallback)(
        (a) => {
          if (null === a) {
            let e = r.current;
            e && ((r.current = null), e());
            let t = n.current;
            t && ((n.current = null), t());
          } else e && (r.current = i(e, a)), t && (n.current = i(t, a));
        },
        [e, t],
      );
    }
    function i(e, t) {
      if ("function" != typeof e)
        return (
          (e.current = t),
          () => {
            e.current = null;
          }
        );
      {
        let r = e(t);
        return "function" == typeof r ? r : () => e(null);
      }
    }
    ("function" == typeof r.default ||
      ("object" == typeof r.default && null !== r.default)) &&
      void 0 === r.default.__esModule &&
      (Object.defineProperty(r.default, "__esModule", { value: !0 }),
      Object.assign(r.default, r),
      (t.exports = r.default));
  },
  284508,
  (e, t, r) => {
    "use strict";
    Object.defineProperty(r, "__esModule", { value: !0 }),
      Object.defineProperty(r, "errorOnce", {
        enumerable: !0,
        get: function () {
          return a;
        },
      });
    let a = (e) => {};
  },
  522016,
  (e, t, r) => {
    "use strict";
    Object.defineProperty(r, "__esModule", { value: !0 });
    var a = {
      default: function () {
        return x;
      },
      useLinkStatus: function () {
        return b;
      },
    };
    for (var n in a) Object.defineProperty(r, n, { enumerable: !0, get: a[n] });
    let i = e.r(190809),
      s = e.r(843476),
      l = i._(e.r(271645)),
      o = e.r(195057),
      d = e.r(8372),
      u = e.r(818581),
      c = e.r(718967),
      h = e.r(405550);
    e.r(233525);
    let f = e.r(388540),
      p = e.r(91949),
      g = e.r(573668),
      m = e.r(509396);
    function x(t) {
      var r, a;
      let n,
        i,
        x,
        [b, v] = (0, l.useOptimistic)(p.IDLE_LINK_STATUS),
        k = (0, l.useRef)(null),
        {
          href: j,
          as: w,
          children: N,
          prefetch: C = null,
          passHref: _,
          replace: P,
          shallow: S,
          scroll: T,
          onClick: E,
          onMouseEnter: M,
          onTouchStart: O,
          legacyBehavior: R = !1,
          onNavigate: L,
          transitionTypes: z,
          ref: A,
          unstable_dynamicOnHover: W,
          ...U
        } = t;
      (n = N),
        R &&
          ("string" == typeof n || "number" == typeof n) &&
          (n = (0, s.jsx)("a", { children: n }));
      let D = l.default.useContext(d.AppRouterContext),
        $ = !1 !== C,
        H =
          !1 !== C
            ? null === (a = C) || "auto" === a
              ? m.FetchStrategy.PPR
              : m.FetchStrategy.Full
            : m.FetchStrategy.PPR,
        K = "string" == typeof (r = w || j) ? r : (0, o.formatUrl)(r);
      if (R) {
        if (n?.$$typeof === Symbol.for("react.lazy"))
          throw Object.defineProperty(
            Error(
              "`<Link legacyBehavior>` received a direct child that is either a Server Component, or JSX that was loaded with React.lazy(). This is not supported. Either remove legacyBehavior, or make the direct child a Client Component that renders the Link's `<a>` tag.",
            ),
            "__NEXT_ERROR_CODE",
            { value: "E863", enumerable: !1, configurable: !0 },
          );
        i = l.default.Children.only(n);
      }
      let B = R ? i && "object" == typeof i && i.ref : A,
        J = l.default.useCallback(
          (e) => (
            null !== D &&
              (k.current = (0, p.mountLinkInstance)(e, K, D, H, $, v)),
            () => {
              k.current &&
                ((0, p.unmountLinkForCurrentNavigation)(k.current),
                (k.current = null)),
                (0, p.unmountPrefetchableInstance)(e);
            }
          ),
          [$, K, D, H, v],
        ),
        F = {
          ref: (0, u.useMergedRef)(J, B),
          onClick(t) {
            R || "function" != typeof E || E(t),
              R &&
                i.props &&
                "function" == typeof i.props.onClick &&
                i.props.onClick(t),
              !D ||
                t.defaultPrevented ||
                (function (t, r, a, n, i, s, o) {
                  if ("u" > typeof window) {
                    let d,
                      { nodeName: u } = t.currentTarget;
                    if (
                      ("A" === u.toUpperCase() &&
                        (((d = t.currentTarget.getAttribute("target")) &&
                          "_self" !== d) ||
                          t.metaKey ||
                          t.ctrlKey ||
                          t.shiftKey ||
                          t.altKey ||
                          (t.nativeEvent && 2 === t.nativeEvent.which))) ||
                      t.currentTarget.hasAttribute("download")
                    )
                      return;
                    if (!(0, g.isLocalURL)(r)) {
                      n && (t.preventDefault(), location.replace(r));
                      return;
                    }
                    if ((t.preventDefault(), s)) {
                      let e = !1;
                      if (
                        (s({
                          preventDefault: () => {
                            e = !0;
                          },
                        }),
                        e)
                      )
                        return;
                    }
                    let { dispatchNavigateAction: c } = e.r(699781);
                    l.default.startTransition(() => {
                      c(
                        r,
                        n ? "replace" : "push",
                        !1 === i
                          ? f.ScrollBehavior.NoScroll
                          : f.ScrollBehavior.Default,
                        a.current,
                        o,
                      );
                    });
                  }
                })(t, K, k, P, T, L, z);
          },
          onMouseEnter(e) {
            R || "function" != typeof M || M(e),
              R &&
                i.props &&
                "function" == typeof i.props.onMouseEnter &&
                i.props.onMouseEnter(e),
              D && $ && (0, p.onNavigationIntent)(e.currentTarget, !0 === W);
          },
          onTouchStart: function (e) {
            R || "function" != typeof O || O(e),
              R &&
                i.props &&
                "function" == typeof i.props.onTouchStart &&
                i.props.onTouchStart(e),
              D && $ && (0, p.onNavigationIntent)(e.currentTarget, !0 === W);
          },
        };
      return (
        (0, c.isAbsoluteUrl)(K)
          ? (F.href = K)
          : (R && !_ && ("a" !== i.type || "href" in i.props)) ||
            (F.href = (0, h.addBasePath)(K)),
        (x = R
          ? l.default.cloneElement(i, F)
          : (0, s.jsx)("a", { ...U, ...F, children: n })),
        (0, s.jsx)(y.Provider, { value: b, children: x })
      );
    }
    e.r(284508);
    let y = (0, l.createContext)(p.IDLE_LINK_STATUS),
      b = () => (0, l.useContext)(y);
    ("function" == typeof r.default ||
      ("object" == typeof r.default && null !== r.default)) &&
      void 0 === r.default.__esModule &&
      (Object.defineProperty(r.default, "__esModule", { value: !0 }),
      Object.assign(r.default, r),
      (t.exports = r.default));
  },
  15174,
  (e) => {
    "use strict";
    e.s(["AGENT_LOCKED", 0, !1, "HOME_PATH", 0, "/agent"]);
  },
  882303,
  (e) => {
    "use strict";
    let t = (0, e.i(456420).default)("users", [
      [
        "path",
        { d: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2", key: "1yyitq" },
      ],
      ["path", { d: "M16 3.128a4 4 0 0 1 0 7.744", key: "16gr8j" }],
      ["path", { d: "M22 21v-2a4 4 0 0 0-3-3.87", key: "kshegd" }],
      ["circle", { cx: "9", cy: "7", r: "4", key: "nufk8" }],
    ]);
    e.s(["Users", 0, t], 882303);
  },
  697886,
  (e) => {
    "use strict";
    let t = (0, e.i(456420).default)("target", [
      ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }],
      ["circle", { cx: "12", cy: "12", r: "6", key: "1vlfrh" }],
      ["circle", { cx: "12", cy: "12", r: "2", key: "1c9p78" }],
    ]);
    e.s(["Target", 0, t], 697886);
  },
  730274,
  (e) => {
    "use strict";
    let t = (0, e.i(456420).default)("send", [
      [
        "path",
        {
          d: "M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z",
          key: "1ffxy3",
        },
      ],
      ["path", { d: "m21.854 2.147-10.94 10.939", key: "12cjpa" }],
    ]);
    e.s(["Send", 0, t], 730274);
  },
  263676,
  (e) => {
    "use strict";
    let t = (0, e.i(456420).default)("x", [
      ["path", { d: "M18 6 6 18", key: "1bl5f8" }],
      ["path", { d: "m6 6 12 12", key: "d8bk6v" }],
    ]);
    e.s(["X", 0, t], 263676);
  },
  91511,
  (e) => {
    "use strict";
    let t = (0, e.i(456420).default)("globe", [
      ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }],
      [
        "path",
        { d: "M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20", key: "13o1zl" },
      ],
      ["path", { d: "M2 12h20", key: "9i4pu4" }],
    ]);
    e.s(["Globe", 0, t], 91511);
  },
  328623,
  (e) => {
    "use strict";
    let t = (0, e.i(456420).default)("sparkles", [
      [
        "path",
        {
          d: "M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z",
          key: "1s2grr",
        },
      ],
      ["path", { d: "M20 2v4", key: "1rf3ol" }],
      ["path", { d: "M22 4h-4", key: "gwowj6" }],
      ["circle", { cx: "4", cy: "20", r: "2", key: "6kqj1y" }],
    ]);
    e.s(["Sparkles", 0, t], 328623);
  },
  870387,
  (e) => {
    "use strict";
    let t = (0, e.i(456420).default)("credit-card", [
      [
        "rect",
        { width: "20", height: "14", x: "2", y: "5", rx: "2", key: "ynyp8z" },
      ],
      ["line", { x1: "2", x2: "22", y1: "10", y2: "10", key: "1b3vmo" }],
    ]);
    e.s(["CreditCard", 0, t], 870387);
  },
  632781,
  714744,
  (e) => {
    "use strict";
    let t = (0, e.i(456420).default)("loader-circle", [
      ["path", { d: "M21 12a9 9 0 1 1-6.219-8.56", key: "13zald" }],
    ]);
    e.s(["Loader2", 0, t], 632781);
    var r = e.i(333815),
      a = e.i(682310);
    function n(e) {
      let t = e.state || {};
      return {
        id: e.id,
        updated_at: e.updated_at ?? null,
        agent: e.agent || "bob",
        goal: e.goal,
        status: e.status || "running",
        log: t.log ?? [],
        current: t.current ?? null,
        items: t.items ?? [],
        reply: t.reply ?? null,
        waiting: !0 === t.waiting,
      };
    }
    async function i(e, t) {
      let r = await fetch("/api/agent/runs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ goal: e, thread: t }),
        }),
        n = await (0, a.safeJson)(r);
      return r.ok && n?.id
        ? { id: n.id }
        : { error: n?.error || "Couldn't start the agent. Please try again." };
    }
    async function s(e) {
      if (e)
        try {
          await fetch("/api/agent/runs/stop", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: e }),
          });
        } catch {}
    }
    async function l(e) {
      let t = (0, r.createClient)(),
        a = "id, agent, goal, status, updated_at, state",
        [{ data: i }, { data: s }] = await Promise.all([
          t.from("agent_runs").select(a).eq("id", e).maybeSingle(),
          t
            .from("agent_runs")
            .select(a)
            .eq("state->>thread", e)
            .order("created_at", { ascending: !0 }),
        ]);
      return i ? [i, ...(s || [])].map(n) : [];
    }
    async function o(e) {
      try {
        await fetch("/api/agent/runs/nudge", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: e }),
        });
      } catch {}
    }
    async function d() {
      let { data: e } = await (0, r.createClient)()
        .from("agent_runs")
        .select("id, goal, status")
        .is("state->>thread", null)
        .order("created_at", { ascending: !1 })
        .limit(30);
      return e || [];
    }
    e.s(
      [
        "RUNS_CHANGED",
        0,
        "agent-runs-changed",
        "listRuns",
        0,
        d,
        "loadThread",
        0,
        l,
        "nudgeRun",
        0,
        o,
        "startRun",
        0,
        i,
        "stopRun",
        0,
        s,
      ],
      714744,
    );
  },
  695914,
  (e) => {
    "use strict";
    var t = e.i(843476),
      r = e.i(271645),
      a = e.i(522016),
      n = e.i(618566),
      i = e.i(456420);
    let s = (0, i.default)("layout-grid", [
      [
        "rect",
        { width: "7", height: "7", x: "3", y: "3", rx: "1", key: "1g98yp" },
      ],
      [
        "rect",
        { width: "7", height: "7", x: "14", y: "3", rx: "1", key: "6d4xhi" },
      ],
      [
        "rect",
        { width: "7", height: "7", x: "14", y: "14", rx: "1", key: "nxv5o0" },
      ],
      [
        "rect",
        { width: "7", height: "7", x: "3", y: "14", rx: "1", key: "1bb6yr" },
      ],
    ]);
    var l = e.i(697886),
      o = e.i(91511),
      d = e.i(882303),
      u = e.i(730274);
    let c = (0, i.default)("settings-2", [
      ["path", { d: "M14 17H5", key: "gfn3mx" }],
      ["path", { d: "M19 7h-9", key: "6i9tg" }],
      ["circle", { cx: "17", cy: "17", r: "3", key: "18b49y" }],
      ["circle", { cx: "7", cy: "7", r: "3", key: "dfmy0x" }],
    ]);
    var h = e.i(870387);
    let f = (0, i.default)("log-out", [
        ["path", { d: "m16 17 5-5-5-5", key: "1bji2h" }],
        ["path", { d: "M21 12H9", key: "dn1m92" }],
        [
          "path",
          { d: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4", key: "1uf3rs" },
        ],
      ]),
      p = (0, i.default)("menu", [
        ["path", { d: "M4 5h16", key: "1tepv9" }],
        ["path", { d: "M4 12h16", key: "1lakjw" }],
        ["path", { d: "M4 19h16", key: "1djgab" }],
      ]);
    var g = e.i(263676),
      m = e.i(328623);
    let x = (0, i.default)("square-pen", [
      [
        "path",
        {
          d: "M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7",
          key: "1m0v6g",
        },
      ],
      [
        "path",
        {
          d: "M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z",
          key: "ohrbg2",
        },
      ],
    ]);
    var y = e.i(632781),
      b = e.i(333815),
      v = e.i(975157),
      k = e.i(15174),
      j = e.i(714744);
    let w = [
        { label: "Agent", href: "/agent", icon: m.Sparkles },
        { label: "Dashboard", href: "/dashboard", icon: s },
        { label: "Leads", href: "/leads", icon: l.Target },
        { label: "Websites", href: "/websites", icon: o.Globe },
        { label: "Prospects", href: "/prospects", icon: d.Users },
        { label: "Outreach", href: "/outreach", icon: u.Send },
        { label: "Settings", href: "/settings", icon: c },
        { label: "Billing", href: "/billing", icon: h.CreditCard },
      ],
      N = [
        { label: "My sites", href: "/websites", icon: o.Globe },
        { label: "Billing", href: "/billing", icon: h.CreditCard },
        { label: "Settings", href: "/settings", icon: c },
      ];
    function C({ size: e = "md" }) {
      return (0, t.jsxs)("div", {
        className: "flex items-center gap-2.5",
        children: [
          (0, t.jsx)("div", {
            className: (0, v.cn)(
              "flex flex-shrink-0 items-center justify-center rounded-lg bg-primary font-bold text-primary-foreground shadow-sm shadow-primary/25",
              "sm" === e ? "size-7 text-xs" : "size-8 text-sm",
            ),
            children: "P",
          }),
          (0, t.jsx)("span", {
            className: (0, v.cn)(
              "font-bold tracking-tight text-foreground",
              "sm" === e ? "text-base" : "text-lg",
            ),
            children: "Prospo",
          }),
        ],
      });
    }
    function _({ label: e, value: r, low: a }) {
      return (0, t.jsxs)("div", {
        className:
          "flex items-center justify-between text-xs [&:not(:first-child)]:mt-1.5",
        children: [
          (0, t.jsx)("span", {
            className: "text-muted-foreground",
            children: e,
          }),
          (0, t.jsx)("span", {
            className: (0, v.cn)(
              "font-semibold tabular-nums",
              a ? "text-destructive" : "text-foreground",
            ),
            children: r,
          }),
        ],
      });
    }
    e.s(
      [
        "Sidebar",
        0,
        function () {
          let [e, i] = (0, r.useState)(!1),
            s = (0, n.usePathname)(),
            l = (0, n.useSearchParams)().get("run"),
            [o, d] = (0, r.useState)([]),
            u = (0, n.useRouter)(),
            c = (0, b.createClient)(),
            [h, m] = (0, r.useState)(!1),
            [P, S] = (0, r.useState)(null);
          (0, r.useEffect)(() => {
            fetch("/api/billing/usage")
              .then((e) => (e.ok ? e.json() : null))
              .then((e) => {
                e && !e.error && S(e);
              })
              .catch(() => {});
          }, [s]),
            (0, r.useEffect)(() => {
              if (k.AGENT_LOCKED) return;
              let e = () =>
                (0, j.listRuns)()
                  .then(d)
                  .catch(() => {});
              return (
                e(),
                window.addEventListener(j.RUNS_CHANGED, e),
                () => window.removeEventListener(j.RUNS_CHANGED, e)
              );
            }, []);
          let T = async () => {
              h ? (await c.auth.signOut(), u.push("/login")) : m(!0);
            },
            E = () =>
              (0, t.jsxs)(t.Fragment, {
                children: [
                  (0, t.jsx)("div", {
                    className:
                      "flex h-16 items-center border-b border-sidebar-border px-5",
                    children: (0, t.jsx)(C, {}),
                  }),
                  k.AGENT_LOCKED
                    ? (0, t.jsx)(t.Fragment, {
                        children: (0, t.jsx)("nav", {
                          className: "flex-1 space-y-0.5 px-3 py-4",
                          children: w.map((e) => {
                            let r = s === e.href || s.startsWith(e.href + "/");
                            return (0, t.jsxs)(
                              a.default,
                              {
                                href: e.href,
                                onClick: () => i(!1),
                                "aria-current": r ? "page" : void 0,
                                className: (0, v.cn)(
                                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150",
                                  r
                                    ? "bg-primary/10 text-primary"
                                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                                ),
                                children: [
                                  (0, t.jsx)(e.icon, {
                                    size: 18,
                                    strokeWidth: 2,
                                    className: "flex-shrink-0",
                                  }),
                                  e.label,
                                ],
                              },
                              e.href,
                            );
                          }),
                        }),
                      })
                    : (0, t.jsxs)(t.Fragment, {
                        children: [
                          (0, t.jsx)("div", {
                            className: "px-3 pt-4",
                            children: (0, t.jsxs)(a.default, {
                              href: "/agent",
                              onClick: () => i(!1),
                              className:
                                "flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-foreground transition-colors duration-150 hover:bg-muted",
                              children: [
                                (0, t.jsx)(x, {
                                  size: 18,
                                  strokeWidth: 2,
                                  className: "flex-shrink-0",
                                }),
                                "New chat",
                              ],
                            }),
                          }),
                          (0, t.jsxs)("nav", {
                            className:
                              "min-h-0 flex-1 overflow-y-auto px-3 py-4",
                            children: [
                              o.length > 0 &&
                                (0, t.jsx)("p", {
                                  className:
                                    "px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground",
                                  children: "Recent",
                                }),
                              (0, t.jsx)("div", {
                                className: "space-y-0.5",
                                children: o.map((e) => {
                                  let r = "/agent" === s && l === e.id;
                                  return (0, t.jsxs)(
                                    a.default,
                                    {
                                      href: `/agent?run=${e.id}`,
                                      onClick: () => i(!1),
                                      "aria-current": r ? "page" : void 0,
                                      className: (0, v.cn)(
                                        "flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors duration-150",
                                        r
                                          ? "bg-primary/10 text-primary"
                                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                                      ),
                                      children: [
                                        (0, t.jsx)("span", {
                                          className: "min-w-0 flex-1 truncate",
                                          children: e.goal,
                                        }),
                                        "running" === e.status &&
                                          (0, t.jsx)(y.Loader2, {
                                            size: 14,
                                            className:
                                              "flex-shrink-0 animate-spin",
                                          }),
                                      ],
                                    },
                                    e.id,
                                  );
                                }),
                              }),
                            ],
                          }),
                          (0, t.jsx)("div", {
                            className: "flex gap-1 px-3 pb-2",
                            children: N.map((e) => {
                              let r =
                                s === e.href || s.startsWith(e.href + "/");
                              return (0, t.jsxs)(
                                a.default,
                                {
                                  href: e.href,
                                  onClick: () => i(!1),
                                  "aria-current": r ? "page" : void 0,
                                  className: (0, v.cn)(
                                    "flex flex-1 flex-col items-center gap-1 rounded-lg px-1 py-2 text-[11px] font-medium transition-colors duration-150",
                                    r
                                      ? "bg-primary/10 text-primary"
                                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                                  ),
                                  children: [
                                    (0, t.jsx)(e.icon, {
                                      size: 16,
                                      strokeWidth: 2,
                                    }),
                                    e.label,
                                  ],
                                },
                                e.href,
                              );
                            }),
                          }),
                        ],
                      }),
                  P &&
                    (0, t.jsx)("div", {
                      className: "px-3 pb-1",
                      children: (0, t.jsxs)(a.default, {
                        href: "/billing",
                        onClick: () => i(!1),
                        className:
                          "block rounded-lg border border-border bg-card px-3 py-2.5 transition-colors hover:bg-muted",
                        children: [
                          (0, t.jsx)(_, {
                            label: "Credits",
                            value: `${P.credits_remaining}/${P.credits_total}`,
                            low: P.credits_remaining < 5,
                          }),
                          (0, t.jsx)(_, {
                            label: "Websites left",
                            value: `${Math.max(0, P.websites_total - P.websites_created_this_period)}/${P.websites_total}`,
                          }),
                          (0, t.jsx)(_, {
                            label: "Leads left",
                            value: `${Math.max(0, P.leads_total - P.leads_used_this_period)}/${P.leads_total}`,
                          }),
                        ],
                      }),
                    }),
                  (0, t.jsx)("div", {
                    className: "border-t border-sidebar-border p-3",
                    children: (0, t.jsxs)("button", {
                      onClick: T,
                      className: (0, v.cn)(
                        "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150",
                        h
                          ? "bg-destructive/10 text-destructive hover:bg-destructive/20"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      ),
                      children: [
                        (0, t.jsx)(f, {
                          size: 18,
                          strokeWidth: 2,
                          className: "flex-shrink-0",
                        }),
                        h ? "Click again to confirm" : "Logout",
                      ],
                    }),
                  }),
                ],
              });
          return (0, t.jsxs)(t.Fragment, {
            children: [
              (0, t.jsxs)("div", {
                className:
                  "fixed inset-x-0 top-0 z-50 flex h-14 items-center justify-between border-b border-sidebar-border bg-sidebar/80 px-4 backdrop-blur-md lg:hidden",
                children: [
                  (0, t.jsx)(C, { size: "sm" }),
                  (0, t.jsx)("button", {
                    onClick: () => i(!e),
                    "aria-label": e ? "Close menu" : "Open menu",
                    className:
                      "rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground",
                    children: e
                      ? (0, t.jsx)(g.X, { className: "size-5" })
                      : (0, t.jsx)(p, { className: "size-5" }),
                  }),
                ],
              }),
              e &&
                (0, t.jsx)("div", {
                  className: "fixed inset-0 z-40 bg-black/50 lg:hidden",
                  onClick: () => i(!1),
                }),
              (0, t.jsx)("aside", {
                className: (0, v.cn)(
                  "fixed bottom-0 left-0 top-14 z-50 flex w-64 transform flex-col border-r border-sidebar-border bg-sidebar transition-transform duration-200 lg:hidden",
                  e ? "translate-x-0" : "-translate-x-full",
                ),
                children: (0, t.jsx)(E, {}),
              }),
              (0, t.jsx)("aside", {
                className:
                  "sticky top-0 hidden h-screen w-60 flex-shrink-0 flex-col border-r border-sidebar-border bg-sidebar lg:flex",
                children: (0, t.jsx)(E, {}),
              }),
            ],
          });
        },
      ],
      695914,
    );
  },
  673635,
  (e) => {
    "use strict";
    var t = e.i(843476),
      r = e.i(271645);
    let a = (0, r.createContext)({ toast: () => {} }),
      n = 0;
    e.s([
      "ToastProvider",
      0,
      function ({ children: e }) {
        let [i, s] = (0, r.useState)([]),
          l = (0, r.useCallback)((e, t = "info") => {
            let r = n++;
            s((a) => [...a, { id: r, message: e, type: t }]),
              setTimeout(() => {
                s((e) => e.filter((e) => e.id !== r));
              }, 4e3);
          }, []);
        return (0, t.jsxs)(a.Provider, {
          value: { toast: l },
          children: [
            e,
            (0, t.jsx)("div", {
              className:
                "fixed bottom-4 right-4 z-[200] flex flex-col gap-2 pointer-events-none",
              children: i.map((e) =>
                (0, t.jsx)(
                  "div",
                  {
                    onClick: () => {
                      var t;
                      return (
                        (t = e.id), void s((e) => e.filter((e) => e.id !== t))
                      );
                    },
                    className: `pointer-events-auto cursor-pointer px-4 py-3 rounded-xl shadow-lg text-sm font-medium animate-in slide-in-from-right-2 fade-in duration-200 max-w-sm ${"success" === e.type ? "bg-emerald-600 text-white" : "error" === e.type ? "bg-red-600 text-white" : "bg-slate-900 text-white"}`,
                    children: e.message,
                  },
                  e.id,
                ),
              ),
            }),
          ],
        });
      },
      "useToast",
      0,
      function () {
        return (0, r.useContext)(a);
      },
    ]);
  },
]);
