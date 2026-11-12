(globalThis.TURBOPACK || (globalThis.TURBOPACK = [])).push([
  "object" == typeof document ? document.currentScript : void 0,
  5014,
  (e) => {
    "use strict";
    var t = e.i(71645);
    let r = (...e) =>
        e
          .filter((e, t, r) => !!e && "" !== e.trim() && r.indexOf(e) === t)
          .join(" ")
          .trim(),
      n = {
        xmlns: "http://www.w3.org/2000/svg",
        width: 24,
        height: 24,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": 2,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      },
      i = (0, t.createContext)({}),
      a = (0, t.forwardRef)(
        (
          {
            color: e,
            size: a,
            width: o,
            height: l,
            strokeWidth: s,
            absoluteStrokeWidth: c,
            nonScalingStroke: u,
            className: d = "",
            children: f,
            iconNode: p = [],
            icon: h = { node: p, aliases: [], size: 24 },
            ...m
          },
          g,
        ) => {
          let {
              size: b = 24,
              strokeWidth: x = 2,
              absoluteStrokeWidth: y = !1,
              nonScalingStroke: w = !1,
              color: k = "currentColor",
              className: j = "",
            } = (0, t.useContext)(i) ?? {},
            v =
              !!f ||
              ((e) => {
                for (let t in e)
                  if (t.startsWith("aria-") || "role" === t || "title" === t)
                    return !0;
                return !1;
              })(m),
            [N, S, P = []] = (function (e, t = {}) {
              return (function (e, t = {}) {
                let i = t.attributeNames ?? {},
                  a = (e) => i[e] ?? e,
                  o = e.size ?? e.width ?? n.width,
                  l = e.size ?? e.height ?? n.height,
                  s =
                    e.aliases
                      ?.filter((e) => "string" == typeof e && "" !== e.trim())
                      .map((e) => `lucide-${e}`) ?? [],
                  c = [...(e.name ? [`lucide-${e.name}`] : []), ...s],
                  u = t.className?.split(" ").filter(Boolean) ?? [],
                  d =
                    !1 === t.includeDefaultClasses
                      ? r(...u)
                      : r("lucide", ...c, ...u),
                  f = t.absoluteStrokeWidth
                    ? (Number(t.strokeWidth ?? n["stroke-width"]) *
                        Number(e.size ?? e.width ?? n.width)) /
                      Number(t.size ?? t.width ?? n.width)
                    : (t.strokeWidth ?? n["stroke-width"]);
                return [
                  "svg",
                  {
                    ...Object.entries(n).reduce(
                      (e, [t, r]) => ((e[a(t)] = r), e),
                      {},
                    ),
                    ...("color" in t && t.color && { [a("stroke")]: t.color }),
                    ...("size" in t &&
                      null != t.size && {
                        [a("width")]: t.size,
                        [a("height")]: t.size,
                      }),
                    ...("width" in t &&
                      null != t.width && { [a("width")]: t.width }),
                    ...("height" in t &&
                      null != t.height && { [a("height")]: t.height }),
                    [a("stroke-width")]: f,
                    ...(d && { [a("class")]: d }),
                    [a("viewBox")]: `0 0 ${o} ${l}`,
                    ...(!1 === t.hasA11yProp
                      ? { [a("aria-hidden")]: "true" }
                      : {}),
                    ...("attributes" in t && t.attributes),
                  },
                  e.node.map((e) => {
                    let [r, n, i] = e,
                      o = t.nonScalingStroke
                        ? { [a("vector-effect")]: "non-scaling-stroke", ...n }
                        : n;
                    return i ? [r, o, i] : [r, o];
                  }),
                ];
              })(e, {
                ...t,
                attributeNames: {
                  ...t.attributeNames,
                  class: "className",
                  "stroke-width": "strokeWidth",
                  "stroke-linecap": "strokeLinecap",
                  "stroke-linejoin": "strokeLinejoin",
                  "vector-effect": "vectorEffect",
                },
              });
            })(h, {
              color: e ?? k,
              width: o ?? a ?? b,
              height: l ?? a ?? b,
              strokeWidth: s ?? x,
              absoluteStrokeWidth: c ?? y,
              nonScalingStroke: u ?? w,
              className: r(j, d),
              hasA11yProp: v,
              attributes: m,
            });
          return (0, t.createElement)(N, { ref: g, ...S }, [
            ...P.map(([e, r]) => (0, t.createElement)(e, r)),
            ...(Array.isArray(f) ? f : [f]),
          ]);
        },
      );
    e.s(["default", 0, a], 5014);
  },
  56420,
  (e) => {
    "use strict";
    var t = e.i(71645),
      r = e.i(5014);
    e.s(
      [
        "f",
        0,
        function (e, n = [], i = []) {
          let a,
            o =
              "string" == typeof e
                ? (function (e, t, r = []) {
                    if (null == t)
                      throw Error(
                        "[lucide]: iconNode is required when icon name is used",
                      );
                    return {
                      name: e
                        ?.replace(/([a-z0-9])([A-Z])/g, "$1-$2")
                        .toLowerCase(),
                      size: 24,
                      node: t,
                      ...(r.length > 0 ? { aliases: r } : {}),
                    };
                  })(e, n, i)
                : e,
            l = (0, t.forwardRef)(({ className: e, ...n }, i) =>
              (0, t.createElement)(r.default, {
                ref: i,
                icon: o,
                className: e,
                ...n,
              }),
            );
          return (
            o.name &&
              (l.displayName =
                (a = ((e) => {
                  let t = "",
                    r = !1;
                  for (let n of e) {
                    if ("-" === n || "_" === n || n <= " ") {
                      r = t.length > 0;
                      continue;
                    }
                    0 === t.length
                      ? (t += n.toLowerCase())
                      : (t += r ? n.toUpperCase() : n),
                      (r = !1);
                  }
                  return t;
                })(o.name))
                  .charAt(0)
                  .toUpperCase() + a.slice(1)),
            l
          );
        },
      ],
      56420,
    );
  },
  68877,
  (e) => {
    "use strict";
    var t = e.i(56420);
    let r = {
      name: "arrow-right",
      size: 24,
      node: [
        ["path", { d: "M5 12h14", key: "1ays0h" }],
        ["path", { d: "m12 5 7 7-7 7", key: "xquz4c" }],
      ],
    };
    r.node;
    let n = (0, t.f)(r);
    e.s(["f", 0, n], 68877);
  },
  89664,
  (e) => {
    "use strict";
    var t = e.i(56420);
    let r = {
      name: "check",
      size: 24,
      node: [["path", { d: "M20 6 9 17l-5-5", key: "1gmf2c" }]],
    };
    r.node;
    let n = (0, t.f)(r);
    e.s(["f", 0, n], 89664);
  },
  91511,
  (e) => {
    "use strict";
    var t = e.i(56420);
    let r = {
      name: "globe",
      size: 24,
      node: [
        ["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }],
        [
          "path",
          {
            d: "M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20",
            key: "13o1zl",
          },
        ],
        ["path", { d: "M2 12h20", key: "9i4pu4" }],
      ],
    };
    r.node;
    let n = (0, t.f)(r);
    e.s(["f", 0, n], 91511);
  },
  71962,
  (e) => {
    "use strict";
    var t = e.i(56420);
    let r = {
      name: "loader-circle",
      size: 24,
      node: [["path", { d: "M21 12a9 9 0 1 1-6.219-8.56", key: "13zald" }]],
      aliases: ["loader-2"],
    };
    r.node;
    let n = (0, t.f)(r);
    e.s(["f", 0, n], 71962);
  },
  95187,
  (e, t, r) => {
    "use strict";
    Object.defineProperty(r, "__esModule", { value: !0 });
    var n = {
      callServer: function () {
        return a.callServer;
      },
      createServerReference: function () {
        return l.createServerReference;
      },
      findSourceMapURL: function () {
        return o.findSourceMapURL;
      },
    };
    for (var i in n) Object.defineProperty(r, i, { enumerable: !0, get: n[i] });
    let a = e.r(32120),
      o = e.r(92245),
      l = e.r(35326);
  },
  22016,
  (e, t, r) => {
    "use strict";
    e.i(47167), Object.defineProperty(r, "__esModule", { value: !0 });
    var n = {
      default: function () {
        return b;
      },
      useLinkStatus: function () {
        return y;
      },
    };
    for (var i in n) Object.defineProperty(r, i, { enumerable: !0, get: n[i] });
    let a = e.r(90809),
      o = e.r(43476),
      l = a._(e.r(71645)),
      s = e.r(95057),
      c = e.r(8372),
      u = e.r(18581),
      d = e.r(2968),
      f = e.r(5550),
      p = e.r(88540),
      h = e.r(91949),
      m = e.r(73668),
      g = e.r(9396);
    function b(t) {
      var r;
      let n,
        i,
        a,
        [b, y] = (0, l.useOptimistic)(h.IDLE_LINK_STATUS),
        w = (0, l.useRef)(null),
        {
          href: k,
          as: j,
          children: v,
          prefetch: N = null,
          passHref: S,
          replace: P,
          shallow: C,
          scroll: $,
          onClick: E,
          onMouseEnter: z,
          onTouchStart: T,
          legacyBehavior: L = !1,
          onNavigate: O,
          transitionTypes: R,
          ref: _,
          unstable_dynamicOnHover: M,
          ...U
        } = t;
      (n = v),
        L &&
          ("string" == typeof n || "number" == typeof n) &&
          (n = (0, o.jsx)("a", { children: n }));
      let A = l.default.useContext(c.AppRouterContext),
        I = !1 !== N,
        F = !1 === N ? "none" : !0 === N ? "full" : "auto",
        B =
          "none" !== F
            ? "auto" === F
              ? g.FetchStrategy.PPR
              : g.FetchStrategy.Full
            : g.FetchStrategy.PPR,
        D = "string" == typeof (r = j || k) ? r : (0, s.formatUrl)(r);
      if (L) {
        if (n?.$$typeof === Symbol.for("react.lazy"))
          throw Error(
            "`<Link legacyBehavior>` received a direct child that is either a Server Component, or JSX that was loaded with React.lazy(). This is not supported. Either remove legacyBehavior, or make the direct child a Client Component that renders the Link's `<a>` tag.",
          );
        i = l.default.Children.only(n);
      }
      let W = L ? i && "object" == typeof i && i.ref : _,
        K,
        q = l.default.useCallback(
          (e) => (
            null !== A &&
              (w.current = (0, h.mountLinkInstance)(e, D, A, B, I, y, K)),
            () => {
              w.current &&
                ((0, h.unmountLinkForCurrentNavigation)(w.current),
                (w.current = null)),
                (0, h.unmountPrefetchableInstance)(e);
            }
          ),
          [I, D, A, B, y, K],
        ),
        J = {
          ref: (0, u.useMergedRef)(q, W),
          onClick(t) {
            L || "function" != typeof E || E(t),
              L &&
                i.props &&
                "function" == typeof i.props.onClick &&
                i.props.onClick(t),
              !A ||
                t.defaultPrevented ||
                (function (t, r, n, i, a, o, l, s = "none") {
                  if ("u" > typeof window) {
                    let c,
                      { nodeName: u } = t.currentTarget;
                    if (
                      ("A" === u.toUpperCase() &&
                        (((c = t.currentTarget.getAttribute("target")) &&
                          "_self" !== c) ||
                          t.metaKey ||
                          t.ctrlKey ||
                          t.shiftKey ||
                          t.altKey ||
                          (t.nativeEvent && 2 === t.nativeEvent.which))) ||
                      t.currentTarget.hasAttribute("download")
                    )
                      return;
                    if (!(0, m.isLocalURL)(r)) {
                      i && (t.preventDefault(), location.replace(r));
                      return;
                    }
                    if ((t.preventDefault(), o)) {
                      let e = !1;
                      if (
                        (o({
                          preventDefault: () => {
                            e = !0;
                          },
                        }),
                        e)
                      )
                        return;
                    }
                    let { navigate: d } = e.r(32916);
                    d(
                      r,
                      i ? "replace" : "push",
                      !1 === a
                        ? p.ScrollBehavior.NoScroll
                        : p.ScrollBehavior.Default,
                      n.current,
                      l,
                      s,
                    );
                  }
                })(t, D, w, P, $, O, R, F);
          },
          onMouseEnter(e) {
            L || "function" != typeof z || z(e),
              L &&
                i.props &&
                "function" == typeof i.props.onMouseEnter &&
                i.props.onMouseEnter(e),
              A && I && (0, h.onNavigationIntent)(e.currentTarget, !0 === M);
          },
          onTouchStart: function (e) {
            L || "function" != typeof T || T(e),
              L &&
                i.props &&
                "function" == typeof i.props.onTouchStart &&
                i.props.onTouchStart(e),
              A && I && (0, h.onNavigationIntent)(e.currentTarget, !0 === M);
          },
        };
      return (
        (0, d.isAbsoluteUrl)(D)
          ? (J.href = D)
          : (L && !S && ("a" !== i.type || "href" in i.props)) ||
            (J.href = (0, f.addBasePath)(D)),
        (a = L
          ? l.default.cloneElement(i, J)
          : (0, o.jsx)("a", { ...U, ...J, children: n })),
        (0, o.jsx)(x.Provider, { value: b, children: a })
      );
    }
    let x = (0, l.createContext)(h.IDLE_LINK_STATUS),
      y = () => (0, l.useContext)(x);
    ("function" == typeof r.default ||
      ("object" == typeof r.default && null !== r.default)) &&
      void 0 === r.default.__esModule &&
      (Object.defineProperty(r.default, "__esModule", { value: !0 }),
      Object.assign(r.default, r),
      (t.exports = r.default));
  },
  18581,
  (e, t, r) => {
    "use strict";
    Object.defineProperty(r, "__esModule", { value: !0 }),
      Object.defineProperty(r, "useMergedRef", {
        enumerable: !0,
        get: function () {
          return i;
        },
      });
    let n = e.r(71645);
    function i(e, t) {
      let r = (0, n.useRef)(null),
        i = (0, n.useRef)(null);
      return (0, n.useCallback)(
        (n) => {
          if (null === n) {
            let e = r.current;
            e && ((r.current = null), e());
            let t = i.current;
            t && ((i.current = null), t());
          } else e && (r.current = a(e, n)), t && (i.current = a(t, n));
        },
        [e, t],
      );
    }
    function a(e, t) {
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
  95057,
  (e, t, r) => {
    "use strict";
    e.i(47167), Object.defineProperty(r, "__esModule", { value: !0 });
    var n = {
      formatUrl: function () {
        return l;
      },
      formatWithValidation: function () {
        return c;
      },
      urlObjectKeys: function () {
        return s;
      },
    };
    for (var i in n) Object.defineProperty(r, i, { enumerable: !0, get: n[i] });
    let a = e.r(90809)._(e.r(98183)),
      o = /https?|ftp|gopher|file/;
    function l(e) {
      let { auth: t, hostname: r } = e,
        n = e.protocol || "",
        i = e.pathname || "",
        l = e.hash || "",
        s = e.query || "",
        c = !1;
      (t = t ? encodeURIComponent(t).replace(/%3A/i, ":") + "@" : ""),
        e.host
          ? (c = t + e.host)
          : r &&
            ((c = t + (~r.indexOf(":") ? `[${r}]` : r)),
            e.port && (c += ":" + e.port)),
        s && "object" == typeof s && (s = String(a.urlQueryToSearchParams(s)));
      let u = e.search || (s && `?${s}`) || "";
      return (
        n && !n.endsWith(":") && (n += ":"),
        e.slashes || ((!n || o.test(n)) && !1 !== c)
          ? ((c = "//" + (c || "")), i && "/" !== i[0] && (i = "/" + i))
          : c || (c = ""),
        l && "#" !== l[0] && (l = "#" + l),
        u && "?" !== u[0] && (u = "?" + u),
        (i = i.replace(/[?#]/g, encodeURIComponent)),
        (u = u.replace("#", "%23")),
        `${n}${c}${i}${u}${l}`
      );
    }
    let s = [
      "auth",
      "hash",
      "host",
      "hostname",
      "href",
      "path",
      "pathname",
      "port",
      "protocol",
      "query",
      "search",
      "slashes",
    ];
    function c(e) {
      return l(e);
    }
  },
  73668,
  (e, t, r) => {
    "use strict";
    Object.defineProperty(r, "__esModule", { value: !0 }),
      Object.defineProperty(r, "isLocalURL", {
        enumerable: !0,
        get: function () {
          return a;
        },
      });
    let n = e.r(2968),
      i = e.r(52817);
    function a(e) {
      if (!(0, n.isAbsoluteUrl)(e)) return !0;
      try {
        let t = (0, n.getLocationOrigin)(),
          r = new URL(e, t);
        return r.origin === t && (0, i.hasBasePath)(r.pathname);
      } catch (e) {
        return !1;
      }
    }
  },
  2968,
  (e, t, r) => {
    "use strict";
    e.i(47167), Object.defineProperty(r, "__esModule", { value: !0 });
    var n = {
      DecodeError: function () {
        return b;
      },
      MiddlewareNotFoundError: function () {
        return k;
      },
      MissingStaticPage: function () {
        return w;
      },
      NormalizeError: function () {
        return x;
      },
      PageNotFoundError: function () {
        return y;
      },
      SP: function () {
        return m;
      },
      ST: function () {
        return g;
      },
      WEB_VITALS: function () {
        return a;
      },
      execOnce: function () {
        return o;
      },
      getDisplayName: function () {
        return d;
      },
      getLocationOrigin: function () {
        return c;
      },
      getURL: function () {
        return u;
      },
      isAbsoluteUrl: function () {
        return s;
      },
      isResSent: function () {
        return f;
      },
      loadGetInitialProps: function () {
        return h;
      },
      normalizeRepeatedSlashes: function () {
        return p;
      },
      stringifyError: function () {
        return j;
      },
    };
    for (var i in n) Object.defineProperty(r, i, { enumerable: !0, get: n[i] });
    let a = ["CLS", "FCP", "INP", "LCP", "TTFB"];
    function o(e) {
      let t,
        r = !1;
      return (...n) => (r || ((r = !0), (t = e(...n))), t);
    }
    let l = /^[a-zA-Z][a-zA-Z\d+\-.]*?:/,
      s = (e) => {
        let t = e.charCodeAt(0);
        return !!((t >= 65 && t <= 90) || (t >= 97 && t <= 122)) && l.test(e);
      };
    function c() {
      let { protocol: e, hostname: t, port: r } = window.location;
      return `${e}//${t}${r ? ":" + r : ""}`;
    }
    function u() {
      let { href: e } = window.location,
        t = c();
      return e.substring(t.length);
    }
    function d(e) {
      return "string" == typeof e ? e : e.displayName || e.name || "Unknown";
    }
    function f(e) {
      return e.finished || e.headersSent;
    }
    function p(e) {
      let t = e.split("?");
      return (
        t[0].replace(/\\/g, "/").replace(/\/\/+/g, "/") +
        (t[1] ? `?${t.slice(1).join("?")}` : "")
      );
    }
    async function h(e, t) {
      let r = t.res || (t.ctx && t.ctx.res);
      if (!e.getInitialProps)
        return t.ctx && t.Component
          ? { pageProps: await h(t.Component, t.ctx) }
          : {};
      let n = await e.getInitialProps(t);
      if (r && f(r)) return n;
      if (!n)
        throw Error(
          `"${d(e)}.getInitialProps()" should resolve to an object. But found "${n}" instead.`,
        );
      return n;
    }
    let m = "u" > typeof performance,
      g =
        m &&
        ["mark", "measure", "getEntriesByName"].every(
          (e) => "function" == typeof performance[e],
        );
    class b extends Error {}
    class x extends Error {}
    class y extends Error {
      constructor(e) {
        super(),
          (this.code = "ENOENT"),
          (this.name = "PageNotFoundError"),
          (this.message = `Cannot find module for page: ${e}`);
      }
    }
    class w extends Error {
      constructor(e, t) {
        super(),
          (this.message = `Failed to load static file for page: ${e} ${t}`);
      }
    }
    class k extends Error {
      constructor() {
        super(),
          (this.code = "ENOENT"),
          (this.message = "Cannot find the middleware module");
      }
    }
    function j(e) {
      return JSON.stringify({ message: e.message, stack: e.stack });
    }
  },
  18566,
  (e, t, r) => {
    t.exports = e.r(76562);
  },
  60119,
  (e) => {
    "use strict";
    var t = e.i(43476),
      r = e.i(22016),
      n = e.i(18566),
      i = e.i(71645),
      a = e.i(68877),
      o = e.i(89664),
      l = e.i(71962),
      s = e.i(84067),
      c = e.i(48085);
    let u = (e, t) => Number(e) / (["JPY", "KRW", "CLP"].includes(t) ? 1 : 100);
    e.s([
      "Pricing",
      0,
      function ({ user: e, configured: d, catalog: f, checkoutReturn: p }) {
        let h = (0, n.useRouter)(),
          m = (0, c.useT)(),
          { locale: g } = (0, c.useLocale)(),
          [b, x] = (0, i.useState)(e?.period ?? "monthly"),
          [y, w] = (0, i.useState)(null),
          [k, j] = (0, i.useState)(null),
          [v, N] = (0, i.useState)(() =>
            "failed" === p
              ? { ok: !1, text: m("pricing.checkoutFailed") }
              : "done" === p && e
                ? { ok: !0, text: m("pricing.pending") }
                : null,
          ),
          S = (0, i.useRef)(!1),
          P = !!(e && d && f),
          C = async () => {
            for (let e = 0; e < 8; e++) {
              await new Promise((t) => setTimeout(t, 0 === e ? 1500 : 2500));
              let t = await fetch("/api/billing/sync", {
                  method: "POST",
                }).catch(() => null),
                r = await t?.json().catch(() => ({}));
              if (t?.ok && r?.plan && "free" !== r.plan) {
                N({
                  ok: !0,
                  text: m("pricing.welcome", { plan: r.plan.toUpperCase() }),
                }),
                  h.push("/hesap#abonelik");
                return;
              }
            }
            N(null), h.replace("/fiyatlar"), h.refresh();
          },
          $ = (0, i.useRef)(C);
        (0, i.useEffect)(() => {
          $.current = C;
        }),
          (0, i.useEffect)(() => {
            !S.current &&
              p &&
              e &&
              ((S.current = !0),
              "failed" === p ? h.replace("/fiyatlar") : $.current());
          }, []);
        let E = (e, t) => f?.[e]?.[t] ?? null,
          z = async (t) => {
            if (!E(t, b) || !e) return;
            N(null), w(t);
            let r = await fetch("/api/billing/checkout", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ plan: t, period: b }),
              }).catch(() => null),
              n = await r?.json().catch(() => ({}));
            r?.ok && n?.url
              ? window.location.assign(n.url)
              : (w(null),
                N({ ok: !1, text: n?.error ?? m("pricing.connectFailed") }));
          },
          T = async (e) => {
            w(e), N(null);
            try {
              let t = await fetch("/api/billing/change", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ plan: e, period: b }),
                }),
                r = await t.json().catch(() => ({}));
              t.ok
                ? (N({
                    ok: !0,
                    text: m("pricing.changed", { plan: m(`plans.${e}`) }),
                  }),
                  h.push("/hesap#abonelik"))
                : N({ ok: !1, text: r.error ?? m("pricing.changeFailed") });
            } finally {
              w(null), j(null);
            }
          };
        return (0, t.jsxs)("div", {
          className: "mt-12",
          children: [
            (0, t.jsx)("div", {
              className: "mb-8 flex justify-center",
              children: (0, t.jsx)("div", {
                className:
                  "flex rounded-full border-2 border-ink bg-white p-1 shadow-hard-sm",
                children: ["monthly", "annual"].map((e) =>
                  (0, t.jsx)(
                    "button",
                    {
                      onClick: () => {
                        x(e), j(null);
                      },
                      className: `rounded-full px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] ${b === e ? "bg-ink text-white" : ""}`,
                      children:
                        "monthly" === e
                          ? m("pricing.monthly")
                          : m("pricing.annual"),
                    },
                    e,
                  ),
                ),
              }),
            }),
            v &&
              (0, t.jsx)("p", {
                role: "status",
                className: `mx-auto mb-6 max-w-xl rounded-xl border-2 p-3 text-center text-[14px] font-medium ${v.ok ? "border-blue bg-blue-soft" : "border-orange bg-orange-soft"}`,
                children: v.text,
              }),
            (0, t.jsx)("div", {
              className: "grid gap-6 lg:grid-cols-3",
              children: ["free", "pro", "studio"].map((n) => {
                let i,
                  c,
                  d = s.q[n],
                  p = m(`plans.${n}`),
                  h = ["f1", "f2", "f3", "f4"].map((e) =>
                    m(`pricing.plans.${n}.${e}`, {
                      n: d.monthlyCredits.toLocaleString(g),
                    }),
                  ),
                  x = "free" === n ? null : E(n, b),
                  w = "free" === n ? null : E(n, "monthly"),
                  v = x
                    ? ((i = u(x.amount, x.currency)),
                      (c = x.currency),
                      new Intl.NumberFormat(g, {
                        style: "currency",
                        currency: c,
                        maximumFractionDigits: i % 1 ? 2 : 0,
                      }).format(i))
                    : (0, s.D)(n, b, g),
                  N =
                    x && w && "annual" === b
                      ? u(x.amount, x.currency)
                      : d.displayPrice.annual,
                  S =
                    x && w && "annual" === b
                      ? u(w.amount, w.currency)
                      : d.displayPrice.monthly,
                  C =
                    "free" !== n && "annual" === b && S > 0
                      ? Math.round((1 - N / (12 * S)) * 100)
                      : 0,
                  $ =
                    e?.plan === n &&
                    ("free" === n || e.period === b || !e.period),
                  L = "highlight" in d && d.highlight,
                  O = "free" !== n && e?.hasSubscription && "free" !== e.plan;
                return (0, t.jsxs)(
                  "div",
                  {
                    className: `brutal relative flex flex-col p-6 ${L ? "grid-blue -translate-y-2 text-white shadow-hard-lg" : "bg-white"}`,
                    children: [
                      L &&
                        (0, t.jsx)("span", {
                          className:
                            "absolute -top-3 end-5 rotate-3 rounded-full border-2 border-ink bg-orange px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-ink shadow-hard-sm",
                          children: m("pricing.popular"),
                        }),
                      (0, t.jsx)("p", {
                        className: `eyebrow ${L ? "text-white/80" : "text-ink-soft"}`,
                        children: p,
                      }),
                      (0, t.jsxs)("p", {
                        className:
                          "mt-3 font-heading text-[44px] font-extrabold leading-none",
                        children: [
                          v ?? "—",
                          "free" !== n &&
                            v &&
                            (0, t.jsxs)("span", {
                              className: `ms-1 text-[15px] font-semibold ${L ? "text-white/75" : "text-ink-soft"}`,
                              children: [
                                "/",
                                "annual" === b
                                  ? m("pricing.perYear")
                                  : m("pricing.perMonth"),
                              ],
                            }),
                        ],
                      }),
                      C > 0 &&
                        (0, t.jsx)("p", {
                          className: `mt-1 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] ${L ? "text-white" : "text-blue"}`,
                          children: m("pricing.save", { n: C }),
                        }),
                      (0, t.jsx)("p", {
                        className: `mt-2 text-[14px] ${L ? "text-white/85" : "text-ink-soft"}`,
                        children: m(`pricing.plans.${n}.tagline`),
                      }),
                      (0, t.jsx)("ul", {
                        className: "mt-6 flex-1 space-y-2.5 text-[14px]",
                        children: h.map((e) =>
                          (0, t.jsxs)(
                            "li",
                            {
                              className: "flex items-start gap-2.5",
                              children: [
                                (0, t.jsx)("span", {
                                  className: `mt-0.5 grid size-5 shrink-0 place-items-center rounded-full ${L ? "bg-white text-blue" : "bg-ink text-white"}`,
                                  children: (0, t.jsx)(o.f, {
                                    className: "size-3",
                                    strokeWidth: 3,
                                  }),
                                }),
                                e,
                              ],
                            },
                            e,
                          ),
                        ),
                      }),
                      (0, t.jsx)("div", {
                        className: "mt-7",
                        children: $
                          ? (0, t.jsx)("span", {
                              className: "btn btn-white w-full cursor-default",
                              children: m("pricing.current"),
                            })
                          : "free" === n
                            ? (0, t.jsx)(r.default, {
                                href: e ? "/panel" : "/kayit",
                                className: "btn btn-white w-full",
                                children: e
                                  ? m("pricing.goPanel")
                                  : m("pricing.startFree"),
                              })
                            : e
                              ? P && x
                                ? O
                                  ? k === n
                                    ? (0, t.jsxs)("div", {
                                        className: "space-y-2",
                                        children: [
                                          (0, t.jsxs)("button", {
                                            onClick: () => T(n),
                                            disabled: !!y,
                                            className: `btn w-full ${L ? "btn-orange" : "btn-ink"}`,
                                            children: [
                                              y === n
                                                ? (0, t.jsx)(l.f, {
                                                    className:
                                                      "size-4 animate-spin",
                                                  })
                                                : null,
                                              " ",
                                              m("pricing.confirmChange", {
                                                plan: p,
                                                period:
                                                  "annual" === b
                                                    ? m("pricing.annual")
                                                    : m("pricing.monthly"),
                                              }),
                                            ],
                                          }),
                                          (0, t.jsx)("button", {
                                            onClick: () => j(null),
                                            disabled: !!y,
                                            className:
                                              "btn btn-white btn-sm w-full",
                                            children: m("common.cancel"),
                                          }),
                                          (0, t.jsx)("p", {
                                            className: `text-[12px] ${L ? "text-white/85" : "text-ink-soft"}`,
                                            children: m("pricing.changeHint"),
                                          }),
                                        ],
                                      })
                                    : (0, t.jsx)("button", {
                                        onClick: () => j(n),
                                        disabled: !!y,
                                        className: `btn w-full ${L ? "btn-orange" : "btn-ink"}`,
                                        children: m("pricing.switchTo", {
                                          plan: p,
                                        }),
                                      })
                                  : (0, t.jsxs)("button", {
                                      onClick: () => z(n),
                                      disabled: !!y,
                                      className: `btn w-full ${L ? "btn-orange" : "btn-ink"}`,
                                      children: [
                                        y === n
                                          ? (0, t.jsx)(l.f, {
                                              className: "size-4 animate-spin",
                                            })
                                          : null,
                                        m("pricing.switchTo", { plan: p }),
                                      ],
                                    })
                                : (0, t.jsx)("button", {
                                    disabled: !0,
                                    className: "btn btn-white w-full",
                                    title: m("pricing.notConfiguredTitle"),
                                    children:
                                      f && !x
                                        ? m("pricing.noPackage")
                                        : m("pricing.notConfigured"),
                                  })
                              : (0, t.jsxs)(r.default, {
                                  href: "/kayit?next=/fiyatlar",
                                  className: `btn w-full ${L ? "btn-orange" : "btn-ink"}`,
                                  children: [
                                    m("pricing.registerUpgrade"),
                                    " ",
                                    (0, t.jsx)(a.f, {
                                      className: "size-4 rtl:rotate-180",
                                    }),
                                  ],
                                }),
                      }),
                    ],
                  },
                  n,
                );
              }),
            }),
          ],
        });
      },
    ]);
  },
  22920,
  (e) => {
    "use strict";
    var t = e.i(43476),
      r = e.i(18566),
      n = e.i(71645),
      i = e.i(89664),
      a = e.i(91511),
      o = e.i(71962),
      l = e.i(68711),
      s = e.i(95187);
    let c = (0, s.createServerReference)(
      "40f1c1d9c3f127bee97459db2b163c722b20861132",
      s.callServer,
      void 0,
      s.findSourceMapURL,
      "setLocaleAction",
    );
    e.s(
      [
        "LanguagePicker",
        0,
        function ({ current: e, variant: s = "menu", tone: u = "light" }) {
          let d = (0, r.useRouter)(),
            [f, p] = (0, n.useTransition)(),
            [h, m] = (0, n.useState)(!1),
            g = (0, n.useRef)(null);
          (0, n.useEffect)(() => {
            if (!h) return;
            let e = (e) => !g.current?.contains(e.target) && m(!1);
            return (
              document.addEventListener("mousedown", e),
              () => document.removeEventListener("mousedown", e)
            );
          }, [h]);
          let b = (e) => {
            m(!1),
              p(async () => {
                await c(e), d.refresh();
              });
          };
          return "grid" === s
            ? (0, t.jsx)("div", {
                className: "grid grid-cols-2 gap-2 sm:grid-cols-4",
                children: l.H.map((r) =>
                  (0, t.jsxs)(
                    "button",
                    {
                      onClick: () => b(r),
                      className: `flex items-center justify-between gap-2 rounded-xl border-2 px-3 py-2.5 text-[14px] font-semibold transition ${r === e ? "border-ink bg-ink text-white" : "border-ink/20 hover:border-ink"}`,
                      children: [
                        (0, t.jsx)("span", { children: l.I[r].name }),
                        r === e
                          ? f
                            ? (0, t.jsx)(o.f, {
                                className: "size-4 animate-spin",
                              })
                            : (0, t.jsx)(i.f, { className: "size-4" })
                          : (0, t.jsx)("span", {
                              className: "font-mono text-[10px] opacity-60",
                              children: l.I[r].flag,
                            }),
                      ],
                    },
                    r,
                  ),
                ),
              })
            : (0, t.jsxs)("div", {
                ref: g,
                className: "relative",
                children: [
                  (0, t.jsxs)("button", {
                    onClick: () => m((e) => !e),
                    "aria-haspopup": "listbox",
                    "aria-expanded": h,
                    "aria-label": "Language",
                    className: `flex h-9 items-center gap-1.5 rounded-full px-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] transition ${"dark" === u ? "text-white/80 hover:bg-white/10" : "hover:bg-paper-2"}`,
                    children: [
                      f
                        ? (0, t.jsx)(o.f, {
                            className: "size-3.5 animate-spin",
                          })
                        : (0, t.jsx)(a.f, { className: "size-3.5" }),
                      " ",
                      l.I[e].flag,
                    ],
                  }),
                  h &&
                    (0, t.jsx)("ul", {
                      role: "listbox",
                      className:
                        "absolute end-0 top-11 z-50 w-44 overflow-hidden rounded-xl border-2 border-ink bg-white py-1 text-ink shadow-hard",
                      children: l.H.map((r) =>
                        (0, t.jsx)(
                          "li",
                          {
                            children: (0, t.jsxs)("button", {
                              role: "option",
                              "aria-selected": r === e,
                              onClick: () => b(r),
                              className:
                                "flex w-full items-center justify-between px-3.5 py-2 text-start text-[14px] hover:bg-paper-2",
                              children: [
                                (0, t.jsx)("span", { children: l.I[r].name }),
                                r === e &&
                                  (0, t.jsx)(i.f, {
                                    className: "size-4 text-blue",
                                  }),
                              ],
                            }),
                          },
                          r,
                        ),
                      ),
                    }),
                ],
              });
        },
      ],
      22920,
    );
  },
  84067,
  (e) => {
    "use strict";
    let t = {
        free: { monthlyCredits: 15, displayPrice: { monthly: 0, annual: 0 } },
        pro: {
          monthlyCredits: 300,
          highlight: !0,
          displayPrice: { monthly: 19, annual: 190 },
        },
        studio: {
          monthlyCredits: 1200,
          displayPrice: { monthly: 59, annual: 590 },
        },
      },
      r = { paywall: ["pro", "studio"], report: ["pro", "studio"] };
    e.s([
      "M",
      0,
      { generate: 3, edit: 2, paywall: 2, report: 3, agent: 1, consult: 0 },
      "q",
      0,
      t,
      "D",
      0,
      function (e, r, n) {
        let i = t[e].displayPrice[r];
        return new Intl.NumberFormat(n, {
          style: "currency",
          currency: "USD",
          maximumFractionDigits: i % 1 ? 2 : 0,
        }).format(i);
      },
      "$",
      0,
      function (e, t) {
        return r[t].includes(e);
      },
    ]);
  },
]);
