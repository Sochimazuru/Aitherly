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
      o = (0, t.forwardRef)(
        (
          {
            color: e,
            size: o,
            width: l,
            height: a,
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
              size: v = 24,
              strokeWidth: b = 2,
              absoluteStrokeWidth: y = !1,
              nonScalingStroke: x = !1,
              color: w = "currentColor",
              className: k = "",
            } = (0, t.useContext)(i) ?? {},
            S =
              !!f ||
              ((e) => {
                for (let t in e)
                  if (t.startsWith("aria-") || "role" === t || "title" === t)
                    return !0;
                return !1;
              })(m),
            [E, N, C = []] = (function (e, t = {}) {
              return (function (e, t = {}) {
                let i = t.attributeNames ?? {},
                  o = (e) => i[e] ?? e,
                  l = e.size ?? e.width ?? n.width,
                  a = e.size ?? e.height ?? n.height,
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
                      (e, [t, r]) => ((e[o(t)] = r), e),
                      {},
                    ),
                    ...("color" in t && t.color && { [o("stroke")]: t.color }),
                    ...("size" in t &&
                      null != t.size && {
                        [o("width")]: t.size,
                        [o("height")]: t.size,
                      }),
                    ...("width" in t &&
                      null != t.width && { [o("width")]: t.width }),
                    ...("height" in t &&
                      null != t.height && { [o("height")]: t.height }),
                    [o("stroke-width")]: f,
                    ...(d && { [o("class")]: d }),
                    [o("viewBox")]: `0 0 ${l} ${a}`,
                    ...(!1 === t.hasA11yProp
                      ? { [o("aria-hidden")]: "true" }
                      : {}),
                    ...("attributes" in t && t.attributes),
                  },
                  e.node.map((e) => {
                    let [r, n, i] = e,
                      l = t.nonScalingStroke
                        ? { [o("vector-effect")]: "non-scaling-stroke", ...n }
                        : n;
                    return i ? [r, l, i] : [r, l];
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
              color: e ?? w,
              width: l ?? o ?? v,
              height: a ?? o ?? v,
              strokeWidth: s ?? b,
              absoluteStrokeWidth: c ?? y,
              nonScalingStroke: u ?? x,
              className: r(k, d),
              hasA11yProp: S,
              attributes: m,
            });
          return (0, t.createElement)(E, { ref: g, ...N }, [
            ...C.map(([e, r]) => (0, t.createElement)(e, r)),
            ...(Array.isArray(f) ? f : [f]),
          ]);
        },
      );
    e.s(["default", 0, o], 5014);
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
          let o,
            l =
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
            a = (0, t.forwardRef)(({ className: e, ...n }, i) =>
              (0, t.createElement)(r.default, {
                ref: i,
                icon: l,
                className: e,
                ...n,
              }),
            );
          return (
            l.name &&
              (a.displayName =
                (o = ((e) => {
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
                })(l.name))
                  .charAt(0)
                  .toUpperCase() + o.slice(1)),
            a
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
  46513,
  (e) => {
    "use strict";
    var t = e.i(56420);
    let r = {
      name: "monitor",
      size: 24,
      node: [
        [
          "rect",
          { width: "20", height: "14", x: "2", y: "3", rx: "2", key: "48i651" },
        ],
        ["line", { x1: "8", x2: "16", y1: "21", y2: "21", key: "1svkeh" }],
        ["line", { x1: "12", x2: "12", y1: "17", y2: "21", key: "vw1qmm" }],
      ],
    };
    r.node;
    let n = (0, t.f)(r);
    e.s(["f", 0, n], 46513);
  },
  86206,
  (e) => {
    "use strict";
    var t = e.i(56420);
    let r = {
      name: "smartphone",
      size: 24,
      node: [
        [
          "rect",
          {
            width: "14",
            height: "20",
            x: "5",
            y: "2",
            rx: "2",
            ry: "2",
            key: "1yt0o3",
          },
        ],
        ["path", { d: "M12 18h.01", key: "mhygvu" }],
      ],
    };
    r.node;
    let n = (0, t.f)(r);
    e.s(["f", 0, n], 86206);
  },
  95187,
  (e, t, r) => {
    "use strict";
    Object.defineProperty(r, "__esModule", { value: !0 });
    var n = {
      callServer: function () {
        return o.callServer;
      },
      createServerReference: function () {
        return a.createServerReference;
      },
      findSourceMapURL: function () {
        return l.findSourceMapURL;
      },
    };
    for (var i in n) Object.defineProperty(r, i, { enumerable: !0, get: n[i] });
    let o = e.r(32120),
      l = e.r(92245),
      a = e.r(35326);
  },
  22016,
  (e, t, r) => {
    "use strict";
    e.i(47167), Object.defineProperty(r, "__esModule", { value: !0 });
    var n = {
      default: function () {
        return v;
      },
      useLinkStatus: function () {
        return y;
      },
    };
    for (var i in n) Object.defineProperty(r, i, { enumerable: !0, get: n[i] });
    let o = e.r(90809),
      l = e.r(43476),
      a = o._(e.r(71645)),
      s = e.r(95057),
      c = e.r(8372),
      u = e.r(18581),
      d = e.r(2968),
      f = e.r(5550),
      p = e.r(88540),
      h = e.r(91949),
      m = e.r(73668),
      g = e.r(9396);
    function v(t) {
      var r;
      let n,
        i,
        o,
        [v, y] = (0, a.useOptimistic)(h.IDLE_LINK_STATUS),
        x = (0, a.useRef)(null),
        {
          href: w,
          as: k,
          children: S,
          prefetch: E = null,
          passHref: N,
          replace: C,
          shallow: j,
          scroll: L,
          onClick: T,
          onMouseEnter: R,
          onTouchStart: A,
          legacyBehavior: M = !1,
          onNavigate: P,
          transitionTypes: z,
          ref: B,
          unstable_dynamicOnHover: $,
          ...O
        } = t;
      (n = S),
        M &&
          ("string" == typeof n || "number" == typeof n) &&
          (n = (0, l.jsx)("a", { children: n }));
      let F = a.default.useContext(c.AppRouterContext),
        I = !1 !== E,
        _ = !1 === E ? "none" : !0 === E ? "full" : "auto",
        U =
          "none" !== _
            ? "auto" === _
              ? g.FetchStrategy.PPR
              : g.FetchStrategy.Full
            : g.FetchStrategy.PPR,
        W = "string" == typeof (r = k || w) ? r : (0, s.formatUrl)(r);
      if (M) {
        if (n?.$$typeof === Symbol.for("react.lazy"))
          throw Error(
            "`<Link legacyBehavior>` received a direct child that is either a Server Component, or JSX that was loaded with React.lazy(). This is not supported. Either remove legacyBehavior, or make the direct child a Client Component that renders the Link's `<a>` tag.",
          );
        i = a.default.Children.only(n);
      }
      let D = M ? i && "object" == typeof i && i.ref : B,
        H,
        K = a.default.useCallback(
          (e) => (
            null !== F &&
              (x.current = (0, h.mountLinkInstance)(e, W, F, U, I, y, H)),
            () => {
              x.current &&
                ((0, h.unmountLinkForCurrentNavigation)(x.current),
                (x.current = null)),
                (0, h.unmountPrefetchableInstance)(e);
            }
          ),
          [I, W, F, U, y, H],
        ),
        q = {
          ref: (0, u.useMergedRef)(K, D),
          onClick(t) {
            M || "function" != typeof T || T(t),
              M &&
                i.props &&
                "function" == typeof i.props.onClick &&
                i.props.onClick(t),
              !F ||
                t.defaultPrevented ||
                (function (t, r, n, i, o, l, a, s = "none") {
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
                    if ((t.preventDefault(), l)) {
                      let e = !1;
                      if (
                        (l({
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
                      !1 === o
                        ? p.ScrollBehavior.NoScroll
                        : p.ScrollBehavior.Default,
                      n.current,
                      a,
                      s,
                    );
                  }
                })(t, W, x, C, L, P, z, _);
          },
          onMouseEnter(e) {
            M || "function" != typeof R || R(e),
              M &&
                i.props &&
                "function" == typeof i.props.onMouseEnter &&
                i.props.onMouseEnter(e),
              F && I && (0, h.onNavigationIntent)(e.currentTarget, !0 === $);
          },
          onTouchStart: function (e) {
            M || "function" != typeof A || A(e),
              M &&
                i.props &&
                "function" == typeof i.props.onTouchStart &&
                i.props.onTouchStart(e),
              F && I && (0, h.onNavigationIntent)(e.currentTarget, !0 === $);
          },
        };
      return (
        (0, d.isAbsoluteUrl)(W)
          ? (q.href = W)
          : (M && !N && ("a" !== i.type || "href" in i.props)) ||
            (q.href = (0, f.addBasePath)(W)),
        (o = M
          ? a.default.cloneElement(i, q)
          : (0, l.jsx)("a", { ...O, ...q, children: n })),
        (0, l.jsx)(b.Provider, { value: v, children: o })
      );
    }
    let b = (0, a.createContext)(h.IDLE_LINK_STATUS),
      y = () => (0, a.useContext)(b);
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
          } else e && (r.current = o(e, n)), t && (i.current = o(t, n));
        },
        [e, t],
      );
    }
    function o(e, t) {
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
        return a;
      },
      formatWithValidation: function () {
        return c;
      },
      urlObjectKeys: function () {
        return s;
      },
    };
    for (var i in n) Object.defineProperty(r, i, { enumerable: !0, get: n[i] });
    let o = e.r(90809)._(e.r(98183)),
      l = /https?|ftp|gopher|file/;
    function a(e) {
      let { auth: t, hostname: r } = e,
        n = e.protocol || "",
        i = e.pathname || "",
        a = e.hash || "",
        s = e.query || "",
        c = !1;
      (t = t ? encodeURIComponent(t).replace(/%3A/i, ":") + "@" : ""),
        e.host
          ? (c = t + e.host)
          : r &&
            ((c = t + (~r.indexOf(":") ? `[${r}]` : r)),
            e.port && (c += ":" + e.port)),
        s && "object" == typeof s && (s = String(o.urlQueryToSearchParams(s)));
      let u = e.search || (s && `?${s}`) || "";
      return (
        n && !n.endsWith(":") && (n += ":"),
        e.slashes || ((!n || l.test(n)) && !1 !== c)
          ? ((c = "//" + (c || "")), i && "/" !== i[0] && (i = "/" + i))
          : c || (c = ""),
        a && "#" !== a[0] && (a = "#" + a),
        u && "?" !== u[0] && (u = "?" + u),
        (i = i.replace(/[?#]/g, encodeURIComponent)),
        (u = u.replace("#", "%23")),
        `${n}${c}${i}${u}${a}`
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
      return a(e);
    }
  },
  73668,
  (e, t, r) => {
    "use strict";
    Object.defineProperty(r, "__esModule", { value: !0 }),
      Object.defineProperty(r, "isLocalURL", {
        enumerable: !0,
        get: function () {
          return o;
        },
      });
    let n = e.r(2968),
      i = e.r(52817);
    function o(e) {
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
        return v;
      },
      MiddlewareNotFoundError: function () {
        return w;
      },
      MissingStaticPage: function () {
        return x;
      },
      NormalizeError: function () {
        return b;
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
        return o;
      },
      execOnce: function () {
        return l;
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
        return k;
      },
    };
    for (var i in n) Object.defineProperty(r, i, { enumerable: !0, get: n[i] });
    let o = ["CLS", "FCP", "INP", "LCP", "TTFB"];
    function l(e) {
      let t,
        r = !1;
      return (...n) => (r || ((r = !0), (t = e(...n))), t);
    }
    let a = /^[a-zA-Z][a-zA-Z\d+\-.]*?:/,
      s = (e) => {
        let t = e.charCodeAt(0);
        return !!((t >= 65 && t <= 90) || (t >= 97 && t <= 122)) && a.test(e);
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
    class v extends Error {}
    class b extends Error {}
    class y extends Error {
      constructor(e) {
        super(),
          (this.code = "ENOENT"),
          (this.name = "PageNotFoundError"),
          (this.message = `Cannot find module for page: ${e}`);
      }
    }
    class x extends Error {
      constructor(e, t) {
        super(),
          (this.message = `Failed to load static file for page: ${e} ${t}`);
      }
    }
    class w extends Error {
      constructor() {
        super(),
          (this.code = "ENOENT"),
          (this.message = "Cannot find the middleware module");
      }
    }
    function k(e) {
      return JSON.stringify({ message: e.message, stack: e.stack });
    }
  },
  18566,
  (e, t, r) => {
    t.exports = e.r(76562);
  },
  22920,
  (e) => {
    "use strict";
    var t = e.i(43476),
      r = e.i(18566),
      n = e.i(71645),
      i = e.i(89664),
      o = e.i(91511),
      l = e.i(71962),
      a = e.i(68711),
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
          let v = (e) => {
            m(!1),
              p(async () => {
                await c(e), d.refresh();
              });
          };
          return "grid" === s
            ? (0, t.jsx)("div", {
                className: "grid grid-cols-2 gap-2 sm:grid-cols-4",
                children: a.H.map((r) =>
                  (0, t.jsxs)(
                    "button",
                    {
                      onClick: () => v(r),
                      className: `flex items-center justify-between gap-2 rounded-xl border-2 px-3 py-2.5 text-[14px] font-semibold transition ${r === e ? "border-ink bg-ink text-white" : "border-ink/20 hover:border-ink"}`,
                      children: [
                        (0, t.jsx)("span", { children: a.I[r].name }),
                        r === e
                          ? f
                            ? (0, t.jsx)(l.f, {
                                className: "size-4 animate-spin",
                              })
                            : (0, t.jsx)(i.f, { className: "size-4" })
                          : (0, t.jsx)("span", {
                              className: "font-mono text-[10px] opacity-60",
                              children: a.I[r].flag,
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
                        ? (0, t.jsx)(l.f, {
                            className: "size-3.5 animate-spin",
                          })
                        : (0, t.jsx)(o.f, { className: "size-3.5" }),
                      " ",
                      a.I[e].flag,
                    ],
                  }),
                  h &&
                    (0, t.jsx)("ul", {
                      role: "listbox",
                      className:
                        "absolute end-0 top-11 z-50 w-44 overflow-hidden rounded-xl border-2 border-ink bg-white py-1 text-ink shadow-hard",
                      children: a.H.map((r) =>
                        (0, t.jsx)(
                          "li",
                          {
                            children: (0, t.jsxs)("button", {
                              role: "option",
                              "aria-selected": r === e,
                              onClick: () => v(r),
                              className:
                                "flex w-full items-center justify-between px-3.5 py-2 text-start text-[14px] hover:bg-paper-2",
                              children: [
                                (0, t.jsx)("span", { children: a.I[r].name }),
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
  17534,
  54703,
  77813,
  (e) => {
    "use strict";
    var t = e.i(43476),
      r = e.i(71645);
    let n = { mobile: { w: 390, h: 844 }, web: { w: 1280, h: 800 } };
    function i(e, t = "") {
      let r = Array.from(
          new Set(
            [e.fonts.heading, e.fonts.body, e.fonts.mono].filter(Boolean),
          ),
        ),
        n = `https://fonts.googleapis.com/css2?${r.map((e) => `family=${encodeURIComponent(e).replace(/%20/g, "+")}:wght@300;400;500;600;700;800`).join("&")}&display=swap`,
        o = Object.entries(e.colors)
          .map(
            ([e, t]) =>
              `--color-${e.replace(/[<>"]/g, "")}: ${t.replace(/[<>"]/g, "")};`,
          )
          .join("\n      ");
      return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${n}">
<script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4.3.3"></script>
<script src="https://unpkg.com/lucide@1.59.0/dist/umd/lucide.min.js"></script>
<style type="text/tailwindcss">
  @theme {
      ${o}
      --font-heading: "${e.fonts.heading.replace(/[<>"]/g, "")}", ui-sans-serif, system-ui, sans-serif;
      --font-body: "${e.fonts.body.replace(/[<>"]/g, "")}", ui-sans-serif, system-ui, sans-serif;
      --font-mono: "${(e.fonts.mono ?? "JetBrains Mono").replace(/[<>"]/g, "")}", ui-monospace, monospace;
  }
  :root { --radius: ${(e.radius ?? "12px").replace(/[<>"]/g, "")}; }
  html, body { margin: 0; padding: 0; background: var(--color-bg, #fff); }
  body { font-family: var(--font-body); color: var(--color-ink, #111); -webkit-font-smoothing: antialiased; overflow: hidden; }
  #root > * { margin: 0 !important; }
</style>
</head><body><div id="root">${t}</div>
<script>
(function(){
  var root = document.getElementById('root');
  var pending = null;
  function icons(){ try { if (window.lucide) { window.lucide.createIcons(window.lucide.icons ? { icons: window.lucide.icons } : undefined); } } catch(e){} }
  function lastVisible(){
    var all = root.querySelectorAll('*');
    for (var i = all.length - 1; i >= 0; i--) {
      var r = all[i].getBoundingClientRect();
      if (r.width > 2 && r.height > 2) return { x: r.left, y: r.top, w: r.width, h: r.height };
    }
    return null;
  }
  function report(){
    var h = Math.max(root.scrollHeight, document.documentElement.scrollHeight);
    parent.postMessage({ type: 'vp:rendered', id: window.name, height: h, cursor: lastVisible() }, '*');
  }
  function schedule(){
    if (pending) cancelAnimationFrame(pending);
    pending = requestAnimationFrame(function(){ pending = requestAnimationFrame(report); });
  }
  window.addEventListener('message', function(ev){
    var d = ev.data || {};
    if (d.type === 'vp:set') { root.innerHTML = d.html; selected = null; place(selBox, null); icons(); schedule(); setTimeout(report, 350); }
    if (d.type === 'vp:export') { parent.postMessage({ type: 'vp:export-result', id: window.name, tree: exportTree() }, '*'); }
    if (d.type === 'vp:edit') { editing = !!d.on; document.body.style.cursor = editing ? 'default' : ''; if (!editing) { if (document.activeElement && document.activeElement.isContentEditable) document.activeElement.blur(); select(null, true); place(hoverBox, null); } }
    if (d.type === 'vp:op') { op(d); }
  });

  /* ---------- in-place editing ---------- */
  var editing = false, selected = null;
  function mkBox(color, style){ var b = document.createElement('div'); b.setAttribute('data-vp-ui', '1'); b.style.cssText = 'position:absolute;pointer-events:none;z-index:2147483646;border:2px ' + style + ' ' + color + ';border-radius:3px;display:none;box-sizing:border-box;'; document.body.appendChild(b); return b; }
  var hoverBox = mkBox('#FE8500', 'dashed'), selBox = mkBox('#106BFF', 'solid');
  function place(b, el){ if (!el || !el.getBoundingClientRect) { b.style.display = 'none'; return; } var r = el.getBoundingClientRect(); b.style.display = 'block'; b.style.left = (r.left + window.scrollX - 2) + 'px'; b.style.top = (r.top + window.scrollY - 2) + 'px'; b.style.width = (r.width + 4) + 'px'; b.style.height = (r.height + 4) + 'px'; }
  function pathOf(el){ var p = []; while (el && el !== root) { var par = el.parentElement; if (!par) return null; p.unshift(Array.prototype.indexOf.call(par.children, el)); el = par; } return el === root ? p : null; }
  function byPath(p){ var el = root; for (var i = 0; i < p.length; i++) { el = el && el.children[p[i]]; } return el || null; }
  var INLINE = { BR: 1, B: 1, STRONG: 1, EM: 1, SPAN: 1, SMALL: 1, U: 1, SUP: 1, SUB: 1 };
  function isTextLeaf(el){ if (!el || el.tagName === 'svg' || el.tagName === 'SVG') return false; for (var i = 0; i < el.children.length; i++) { var c = el.children[i]; if (!INLINE[c.tagName] || c.children.length) return false; } return el.textContent.trim().length > 0; }
  function pick(ev){ var el = ev.target; if (el && el.nodeType !== 1) el = el.parentElement; if (el && el.closest) { var svg = el.closest('svg'); if (svg) el = svg; } if (!el || el === root || !root.contains(el)) return null; return el; }
  function describe(el){ return { type: 'vp:select', id: window.name, path: pathOf(el), tag: el.tagName.toLowerCase(), cls: el.getAttribute('class') || '', text: isTextLeaf(el) ? el.innerText : null, icon: el.getAttribute('data-lucide') || null, html: el.outerHTML.slice(0, 1500) }; }
  function select(el, silent){ selected = el; place(selBox, el); if (!silent) parent.postMessage(el ? describe(el) : { type: 'vp:select', id: window.name, path: null }, '*'); }
  function serialize(){
    var clone = root.cloneNode(true);
    clone.querySelectorAll('[contenteditable]').forEach(function(n){ n.removeAttribute('contenteditable'); });
    clone.querySelectorAll('svg[data-lucide]').forEach(function(s){ var i = document.createElement('i'); i.setAttribute('data-lucide', s.getAttribute('data-lucide')); var c = (s.getAttribute('class') || '').split(' ').filter(function(x){ return x && x !== 'lucide' && x.indexOf('lucide-') !== 0; }).join(' '); if (c) i.setAttribute('class', c); s.parentNode.replaceChild(i, s); });
    return clone.innerHTML;
  }
  function changed(){ parent.postMessage({ type: 'vp:changed', id: window.name, html: serialize() }, '*'); schedule(); setTimeout(function(){ place(selBox, selected); }, 30); }
  function op(d){
    var el = d.path ? byPath(d.path) : selected; if (!el) return;
    if (d.op === 'text') { el.innerText = String(d.value || ''); }
    else if (d.op === 'class') { el.setAttribute('class', String(d.value || '')); }
    else if (d.op === 'delete') { el.remove(); select(null); }
    else if (d.op === 'duplicate') { var c = el.cloneNode(true); el.after(c); select(c); }
    else if (d.op === 'up') { if (el.previousElementSibling) { el.previousElementSibling.before(el); } }
    else if (d.op === 'down') { if (el.nextElementSibling) { el.nextElementSibling.after(el); } }
    else if (d.op === 'icon') { var n = document.createElement('i'); n.setAttribute('data-lucide', String(d.value || 'circle')); var cls = (el.getAttribute('class') || '').split(' ').filter(function(x){ return x && x !== 'lucide' && x.indexOf('lucide-') !== 0; }).join(' '); if (cls) n.setAttribute('class', cls); el.replaceWith(n); icons(); el = root.querySelector('[data-lucide="' + String(d.value || 'circle').replace(/"/g, '') + '"]'); }
    changed();
    if (el && el.isConnected && d.op !== 'delete') select(el);
  }
  document.addEventListener('mousemove', function(ev){ if (editing) place(hoverBox, pick(ev)); }, true);
  document.addEventListener('mouseleave', function(){ place(hoverBox, null); });
  document.addEventListener('click', function(ev){ if (!editing) return; var el = pick(ev); if (selected && selected.isContentEditable && el === selected) return; ev.preventDefault(); ev.stopPropagation(); select(el); }, true);
  document.addEventListener('dblclick', function(ev){ if (!editing) return; ev.preventDefault(); var el = pick(ev); if (!el || !isTextLeaf(el)) return; select(el); el.setAttribute('contenteditable', 'true'); el.style.outline = 'none'; el.focus(); });
  document.addEventListener('focusout', function(ev){ var el = ev.target; if (el && el.getAttribute && el.getAttribute('contenteditable')) { el.removeAttribute('contenteditable'); el.style.outline = ''; if (!el.getAttribute('style')) el.removeAttribute('style'); changed(); if (selected === el) parent.postMessage(describe(el), '*'); } });
  document.addEventListener('keydown', function(ev){
    if (!editing) return;
    var active = document.activeElement && document.activeElement.isContentEditable;
    if (ev.key === 'Escape') { if (active) document.activeElement.blur(); else select(null); }
    if (!active && selected && (ev.key === 'Delete' || ev.key === 'Backspace')) { ev.preventDefault(); op({ op: 'delete' }); }
    if (active && ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); document.activeElement.blur(); }
  });
  document.addEventListener('wheel', function(ev){ if (!editing) return; ev.preventDefault(); parent.postMessage({ type: 'vp:wheel', id: window.name, dx: ev.deltaX, dy: ev.deltaY }, '*'); }, { passive: false });
  window.addEventListener('load', function(){ icons(); schedule(); setTimeout(report, 400); setTimeout(report, 1200); });
  document.fonts && document.fonts.ready.then(schedule);

  /* ---------- Figma export: DOM → layer tree ---------- */
  function rgba(c){
    var m = c && c.match(/rgba?\\(([^)]+)\\)/); if (!m) return null;
    var p = m[1].split(/[ ,/]+/).filter(Boolean).map(parseFloat);
    var a = p.length > 3 ? p[3] : 1; if (a === 0) return null;
    return { r: p[0]/255, g: p[1]/255, b: p[2]/255, a: a };
  }
  function shadow(s){
    if (!s || s === 'none') return null;
    var m = s.match(/(rgba?\\([^)]+\\))\\s+(-?[\\d.]+)px\\s+(-?[\\d.]+)px\\s+([\\d.]+)px(?:\\s+(-?[\\d.]+)px)?/);
    if (!m) return null;
    return { color: rgba(m[1]), x: +m[2], y: +m[3], blur: +m[4], spread: +(m[5]||0) };
  }
  function family(f){ return (f || '').split(',')[0].replace(/["']/g,'').trim(); }
  var base = null;
  function box(el){ var r = el.getBoundingClientRect(); return { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height }; }
  function textNode(t, cs){
    var range = document.createRange(); range.selectNodeContents(t);
    var r = range.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return null;
    var chars = t.textContent.replace(/\\s+/g,' ').trim();
    if (cs.textTransform === 'uppercase') chars = chars.toUpperCase();
    if (cs.textTransform === 'lowercase') chars = chars.toLowerCase();
    var lh = parseFloat(cs.lineHeight); var multi = r.height > (isNaN(lh) ? parseFloat(cs.fontSize)*1.6 : lh*1.5);
    return { type: 'TEXT', characters: chars, x: r.left - base.left, y: r.top - base.top, w: r.width + 2, h: r.height,
      font: family(cs.fontFamily), size: parseFloat(cs.fontSize), weight: parseInt(cs.fontWeight,10) || 400,
      italic: cs.fontStyle === 'italic', color: rgba(cs.color), lineHeight: isNaN(lh) ? null : lh,
      letterSpacing: parseFloat(cs.letterSpacing) || 0, align: cs.textAlign, wrap: multi,
      decoration: cs.textDecorationLine };
  }
  function walk(el, out){
    var cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return;
    var tag = el.tagName.toLowerCase();
    var b = box(el);
    if (tag === 'svg') {
      var clone = el.cloneNode(true); clone.setAttribute('width', b.w); clone.setAttribute('height', b.h);
      var svg = clone.outerHTML.replace(/currentColor/g, cs.color);
      out.push({ type: 'SVG', name: 'icon', svg: svg, x: b.x, y: b.y, w: b.w, h: b.h }); return;
    }
    if (tag === 'img') { out.push({ type: 'IMAGE', name: el.alt || 'image', src: el.currentSrc || el.src, x: b.x, y: b.y, w: b.w, h: b.h, radius: parseFloat(cs.borderTopLeftRadius)||0 }); return; }
    var fill = rgba(cs.backgroundColor);
    var bw = parseFloat(cs.borderTopWidth) || 0;
    var stroke = bw > 0 && cs.borderTopStyle !== 'none' ? rgba(cs.borderTopColor) : null;
    var sh = shadow(cs.boxShadow);
    var visual = fill || stroke || sh || cs.overflow === 'hidden';
    var node = { type: 'FRAME', name: (el.getAttribute('aria-label') || tag), x: b.x, y: b.y, w: b.w, h: b.h,
      fill: fill, stroke: stroke, strokeWidth: bw, dashed: cs.borderTopStyle === 'dashed',
      radius: [parseFloat(cs.borderTopLeftRadius)||0, parseFloat(cs.borderTopRightRadius)||0, parseFloat(cs.borderBottomRightRadius)||0, parseFloat(cs.borderBottomLeftRadius)||0],
      opacity: parseFloat(cs.opacity), clip: cs.overflow === 'hidden', shadow: sh, children: [] };
    var target = visual ? node.children : out;
    for (var i = 0; i < el.childNodes.length; i++) {
      var c = el.childNodes[i];
      if (c.nodeType === 3 && c.textContent.trim()) { var t = textNode(c, cs); if (t) target.push(t); }
      else if (c.nodeType === 1) walk(c, target);
    }
    if (visual) out.push(node);
  }
  function exportTree(){
    var first = root.firstElementChild; if (!first) return null;
    base = first.getBoundingClientRect();
    var cs = getComputedStyle(first);
    var frame = { type: 'FRAME', name: 'Screen', x: 0, y: 0, w: base.width, h: base.height,
      fill: rgba(cs.backgroundColor) || rgba(getComputedStyle(document.body).backgroundColor), radius: [0,0,0,0], clip: true, children: [] };
    for (var i = 0; i < first.childNodes.length; i++) {
      var c = first.childNodes[i];
      if (c.nodeType === 3 && c.textContent.trim()) { var t = textNode(c, cs); if (t) frame.children.push(t); }
      else if (c.nodeType === 1) walk(c, frame.children);
    }
    return frame;
  }
})();
</script>
</body></html>`;
    }
    e.s(["r", 0, n, "d", 0, i], 54703);
    let o = (0, r.forwardRef)(function (
      {
        frameId: e,
        system: n,
        html: o,
        width: l,
        minHeight: a,
        live: s = !1,
        onRendered: c,
        onSelect: u,
        onChanged: d,
        onWheel: f,
        className: p,
        title: h,
      },
      m,
    ) {
      let g = (0, r.useRef)(null),
        v = (0, r.useRef)(o),
        b = (0, r.useRef)([]),
        y = (0, r.useRef)(c),
        x = (0, r.useRef)({ onSelect: u, onChanged: d, onWheel: f });
      (0, r.useEffect)(() => {
        (y.current = c),
          (x.current = { onSelect: u, onChanged: d, onWheel: f });
      }, [c, u, d, f]);
      let w = (0, r.useMemo)(() => i(n, s ? v.current : o), [n, s ? null : o]);
      return (
        (0, r.useEffect)(() => {
          let e = (e) => {
            if (e.source !== g.current?.contentWindow) return;
            let t = e.data;
            "vp:rendered" === t.type &&
              y.current?.(t.height ?? a, t.cursor ?? null),
              "vp:select" === t.type &&
                x.current.onSelect?.(
                  t.path
                    ? {
                        path: t.path,
                        tag: t.tag ?? "div",
                        cls: t.cls ?? "",
                        text: t.text ?? null,
                        icon: t.icon ?? null,
                        html: t.html ?? "",
                      }
                    : null,
                ),
              "vp:changed" === t.type &&
                "string" == typeof t.html &&
                ((v.current = t.html), x.current.onChanged?.(t.html)),
              "vp:wheel" === t.type &&
                x.current.onWheel?.(t.dx ?? 0, t.dy ?? 0),
              "vp:export-result" === t.type &&
                b.current.splice(0).forEach((e) => e(t.tree));
          };
          return (
            window.addEventListener("message", e),
            () => window.removeEventListener("message", e)
          );
        }, [a]),
        (0, r.useImperativeHandle)(m, () => ({
          setHtml(e) {
            (v.current = e),
              g.current?.contentWindow?.postMessage(
                { type: "vp:set", html: e },
                "*",
              );
          },
          setEditing(e) {
            g.current?.contentWindow?.postMessage(
              { type: "vp:edit", on: e },
              "*",
            );
          },
          op(e, t, r) {
            g.current?.contentWindow?.postMessage(
              { type: "vp:op", op: e, path: t, value: r },
              "*",
            );
          },
          exportTree: () =>
            new Promise((e) => {
              b.current.push(e),
                g.current?.contentWindow?.postMessage(
                  { type: "vp:export" },
                  "*",
                ),
                setTimeout(() => e(null), 5e3);
            }),
        })),
        (0, t.jsx)("iframe", {
          ref: g,
          name: e,
          title: h ?? "Preview",
          sandbox: "allow-scripts",
          srcDoc: w,
          onLoad: () => {
            s &&
              v.current &&
              g.current?.contentWindow?.postMessage(
                { type: "vp:set", html: v.current },
                "*",
              );
          },
          className: p,
          style: {
            width: l,
            height: "100%",
            minHeight: a,
            border: 0,
            display: "block",
            background: n.colors.bg ?? "#fff",
          },
        })
      );
    });
    e.s(["f", 0, o], 77813),
      e.s(
        [
          "ScreenThumb",
          0,
          function ({
            html: e,
            system: i,
            platform: l,
            height: a = 260,
            interactive: s = !1,
            frameId: c,
            autoHeight: u = !1,
            size: d,
            square: f = !1,
          }) {
            let p = (0, r.useRef)(null),
              [h, m] = (0, r.useState)(0),
              g = d ?? n[l],
              [v, b] = (0, r.useState)(g.h),
              y = h > 0 && (u || f) ? Math.round((f ? g.h : v) * h) : a;
            return (
              (0, r.useEffect)(() => {
                let e = p.current;
                if (!e) return;
                let t = new ResizeObserver(([e]) =>
                  m(e.contentRect.width / g.w),
                );
                return t.observe(e), () => t.disconnect();
              }, [g.w]),
              (0, t.jsx)("div", {
                ref: p,
                className: "relative w-full overflow-hidden",
                style: { height: y },
                children:
                  h > 0 &&
                  (0, t.jsx)("div", {
                    className: s ? "" : "pointer-events-none",
                    style: {
                      width: g.w,
                      height: y / h,
                      transform: `scale(${h})`,
                      transformOrigin: "0 0",
                    },
                    dir: "ltr",
                    children: (0, t.jsx)(o, {
                      frameId: c ?? "thumb",
                      system: i,
                      html: e,
                      width: g.w,
                      minHeight: y / h,
                      title: "Preview",
                      onRendered: u
                        ? (e) =>
                            b((t) =>
                              Math.abs(t - e) > 2 ? Math.min(e, 6e3) : t,
                            )
                        : void 0,
                    }),
                  }),
              })
            );
          },
        ],
        17534,
      );
  },
  54921,
  (e) => {
    "use strict";
    var t = e.i(43476),
      r = e.i(18566),
      n = e.i(71645),
      i = e.i(68877),
      o = e.i(46513),
      l = e.i(86206),
      a = e.i(48085);
    e.s([
      "HeroPrompt",
      0,
      function ({ loggedIn: e }) {
        let s = (0, r.useRouter)(),
          c = (0, a.useT)(),
          u = [
            c("landing.examples.e1"),
            c("landing.examples.e2"),
            c("landing.examples.e3"),
            c("landing.examples.e4"),
          ],
          [d, f] = (0, n.useState)(""),
          [p, h] = (0, n.useState)("web"),
          [m, g] = (0, n.useState)(0),
          [v, b] = (0, n.useState)("");
        (0, n.useEffect)(() => {
          if (d) return;
          let e = u[m],
            t = 0,
            r = setInterval(() => {
              t++,
                b(e.slice(0, t)),
                t >= e.length &&
                  (clearInterval(r),
                  setTimeout(() => g((e) => (e + 1) % u.length), 1800));
            }, 28);
          return () => clearInterval(r);
        }, [m, d, c]);
        let y = () => {
          let t = new URLSearchParams({ brief: d.trim() || u[m], platform: p }),
            r = `/panel/yeni?${t}`;
          s.push(e ? r : `/kayit?next=${encodeURIComponent(r)}`);
        };
        return (0, t.jsxs)("form", {
          onSubmit: (e) => {
            e.preventDefault(), y();
          },
          className:
            "brutal relative mx-auto w-full max-w-2xl bg-white p-2 text-start shadow-hard-lg",
          children: [
            (0, t.jsx)("label", {
              htmlFor: "hero-brief",
              className: "sr-only",
              children: c("landing.promptLabel"),
            }),
            (0, t.jsx)("textarea", {
              id: "hero-brief",
              value: d,
              onChange: (e) => f(e.target.value),
              onKeyDown: (e) => {
                "Enter" === e.key && (e.metaKey || e.ctrlKey) && y();
              },
              rows: 3,
              placeholder: v,
              className:
                "block w-full resize-none rounded-xl bg-transparent px-4 pt-3 text-[16px] leading-relaxed text-ink placeholder:text-ink-soft/70 focus:outline-none",
            }),
            (0, t.jsxs)("div", {
              className: "flex flex-wrap items-center gap-2 px-2 pb-1 pt-2",
              children: [
                (0, t.jsx)("div", {
                  className: "flex rounded-full border-2 border-ink p-0.5",
                  role: "radiogroup",
                  "aria-label": "Platform",
                  children: [
                    ["web", c("common.web"), o.f],
                    ["mobile", c("common.mobile"), l.f],
                  ].map(([e, r, n]) =>
                    (0, t.jsxs)(
                      "button",
                      {
                        type: "button",
                        role: "radio",
                        "aria-checked": p === e,
                        onClick: () => h(e),
                        className: `flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] ${p === e ? "bg-ink text-white" : "text-ink"}`,
                        children: [
                          (0, t.jsx)(n, { className: "size-3.5" }),
                          " ",
                          r,
                        ],
                      },
                      e,
                    ),
                  ),
                }),
                (0, t.jsxs)("button", {
                  type: "submit",
                  className: "btn btn-orange ms-auto",
                  children: [
                    c("landing.promptCta"),
                    " ",
                    (0, t.jsx)(i.f, { className: "size-4 rtl:rotate-180" }),
                  ],
                }),
              ],
            }),
          ],
        });
      },
    ]);
  },
]);
