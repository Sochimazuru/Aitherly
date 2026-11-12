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
      s = (0, t.createContext)({}),
      a = (0, t.forwardRef)(
        (
          {
            color: e,
            size: a,
            width: i,
            height: o,
            strokeWidth: l,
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
              size: x = 24,
              strokeWidth: b = 2,
              absoluteStrokeWidth: y = !1,
              nonScalingStroke: k = !1,
              color: v = "currentColor",
              className: j = "",
            } = (0, t.useContext)(s) ?? {},
            N =
              !!f ||
              ((e) => {
                for (let t in e)
                  if (t.startsWith("aria-") || "role" === t || "title" === t)
                    return !0;
                return !1;
              })(m),
            [w, S, C = []] = (function (e, t = {}) {
              return (function (e, t = {}) {
                let s = t.attributeNames ?? {},
                  a = (e) => s[e] ?? e,
                  i = e.size ?? e.width ?? n.width,
                  o = e.size ?? e.height ?? n.height,
                  l =
                    e.aliases
                      ?.filter((e) => "string" == typeof e && "" !== e.trim())
                      .map((e) => `lucide-${e}`) ?? [],
                  c = [...(e.name ? [`lucide-${e.name}`] : []), ...l],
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
                    [a("viewBox")]: `0 0 ${i} ${o}`,
                    ...(!1 === t.hasA11yProp
                      ? { [a("aria-hidden")]: "true" }
                      : {}),
                    ...("attributes" in t && t.attributes),
                  },
                  e.node.map((e) => {
                    let [r, n, s] = e,
                      i = t.nonScalingStroke
                        ? { [a("vector-effect")]: "non-scaling-stroke", ...n }
                        : n;
                    return s ? [r, i, s] : [r, i];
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
              color: e ?? v,
              width: i ?? a ?? x,
              height: o ?? a ?? x,
              strokeWidth: l ?? b,
              absoluteStrokeWidth: c ?? y,
              nonScalingStroke: u ?? k,
              className: r(j, d),
              hasA11yProp: N,
              attributes: m,
            });
          return (0, t.createElement)(w, { ref: g, ...S }, [
            ...C.map(([e, r]) => (0, t.createElement)(e, r)),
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
        function (e, n = [], s = []) {
          let a,
            i =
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
                  })(e, n, s)
                : e,
            o = (0, t.forwardRef)(({ className: e, ...n }, s) =>
              (0, t.createElement)(r.default, {
                ref: s,
                icon: i,
                className: e,
                ...n,
              }),
            );
          return (
            i.name &&
              (o.displayName =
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
                })(i.name))
                  .charAt(0)
                  .toUpperCase() + a.slice(1)),
            o
          );
        },
      ],
      56420,
    );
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
  82022,
  (e) => {
    "use strict";
    var t = e.i(56420);
    let r = {
      name: "external-link",
      size: 24,
      node: [
        ["path", { d: "M15 3h6v6", key: "1q9fwt" }],
        ["path", { d: "M10 14 21 3", key: "gplh6r" }],
        [
          "path",
          {
            d: "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6",
            key: "a6xqqp",
          },
        ],
      ],
    };
    r.node;
    let n = (0, t.f)(r);
    e.s(["f", 0, n], 82022);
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
  58925,
  (e) => {
    "use strict";
    var t = e.i(56420);
    let r = {
      name: "key-round",
      size: 24,
      node: [
        [
          "path",
          {
            d: "M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z",
            key: "1s6t7t",
          },
        ],
        [
          "circle",
          {
            cx: "16.5",
            cy: "7.5",
            r: ".5",
            fill: "currentColor",
            key: "w0ekpg",
          },
        ],
      ],
    };
    r.node;
    let n = (0, t.f)(r);
    e.s(["f", 0, n], 58925);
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
  6537,
  (e) => {
    "use strict";
    var t = e.i(56420);
    let r = {
      name: "lock",
      size: 24,
      node: [
        [
          "rect",
          {
            width: "18",
            height: "11",
            x: "3",
            y: "11",
            rx: "2",
            ry: "2",
            key: "1w4ew1",
          },
        ],
        ["path", { d: "M7 11V7a5 5 0 0 1 10 0v4", key: "fwvmzm" }],
      ],
    };
    r.node;
    let n = (0, t.f)(r);
    e.s(["f", 0, n], 6537);
  },
  59659,
  (e) => {
    "use strict";
    var t = e.i(56420);
    let r = {
      name: "trash",
      size: 24,
      node: [
        ["path", { d: "M10 11v6", key: "nco0om" }],
        ["path", { d: "M14 11v6", key: "outv1u" }],
        [
          "path",
          { d: "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6", key: "miytrc" },
        ],
        ["path", { d: "M3 6h18", key: "d0wm0j" }],
        [
          "path",
          { d: "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2", key: "e791ji" },
        ],
      ],
      aliases: ["trash-2"],
    };
    r.node;
    let n = (0, t.f)(r);
    e.s(["f", 0, n], 59659);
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
        return o.createServerReference;
      },
      findSourceMapURL: function () {
        return i.findSourceMapURL;
      },
    };
    for (var s in n) Object.defineProperty(r, s, { enumerable: !0, get: n[s] });
    let a = e.r(32120),
      i = e.r(92245),
      o = e.r(35326);
  },
  22016,
  (e, t, r) => {
    "use strict";
    e.i(47167), Object.defineProperty(r, "__esModule", { value: !0 });
    var n = {
      default: function () {
        return x;
      },
      useLinkStatus: function () {
        return y;
      },
    };
    for (var s in n) Object.defineProperty(r, s, { enumerable: !0, get: n[s] });
    let a = e.r(90809),
      i = e.r(43476),
      o = a._(e.r(71645)),
      l = e.r(95057),
      c = e.r(8372),
      u = e.r(18581),
      d = e.r(2968),
      f = e.r(5550),
      p = e.r(88540),
      h = e.r(91949),
      m = e.r(73668),
      g = e.r(9396);
    function x(t) {
      var r;
      let n,
        s,
        a,
        [x, y] = (0, o.useOptimistic)(h.IDLE_LINK_STATUS),
        k = (0, o.useRef)(null),
        {
          href: v,
          as: j,
          children: N,
          prefetch: w = null,
          passHref: S,
          replace: C,
          shallow: z,
          scroll: P,
          onClick: E,
          onMouseEnter: M,
          onTouchStart: L,
          legacyBehavior: T = !1,
          onNavigate: _,
          transitionTypes: O,
          ref: $,
          unstable_dynamicOnHover: R,
          ...A
        } = t;
      (n = N),
        T &&
          ("string" == typeof n || "number" == typeof n) &&
          (n = (0, i.jsx)("a", { children: n }));
      let K = o.default.useContext(c.AppRouterContext),
        U = !1 !== w,
        I = !1 === w ? "none" : !0 === w ? "full" : "auto",
        B =
          "none" !== I
            ? "auto" === I
              ? g.FetchStrategy.PPR
              : g.FetchStrategy.Full
            : g.FetchStrategy.PPR,
        W = "string" == typeof (r = j || v) ? r : (0, l.formatUrl)(r);
      if (T) {
        if (n?.$$typeof === Symbol.for("react.lazy"))
          throw Error(
            "`<Link legacyBehavior>` received a direct child that is either a Server Component, or JSX that was loaded with React.lazy(). This is not supported. Either remove legacyBehavior, or make the direct child a Client Component that renders the Link's `<a>` tag.",
          );
        s = o.default.Children.only(n);
      }
      let F = T ? s && "object" == typeof s && s.ref : $,
        D,
        q = o.default.useCallback(
          (e) => (
            null !== K &&
              (k.current = (0, h.mountLinkInstance)(e, W, K, B, U, y, D)),
            () => {
              k.current &&
                ((0, h.unmountLinkForCurrentNavigation)(k.current),
                (k.current = null)),
                (0, h.unmountPrefetchableInstance)(e);
            }
          ),
          [U, W, K, B, y, D],
        ),
        V = {
          ref: (0, u.useMergedRef)(q, F),
          onClick(t) {
            T || "function" != typeof E || E(t),
              T &&
                s.props &&
                "function" == typeof s.props.onClick &&
                s.props.onClick(t),
              !K ||
                t.defaultPrevented ||
                (function (t, r, n, s, a, i, o, l = "none") {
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
                      s && (t.preventDefault(), location.replace(r));
                      return;
                    }
                    if ((t.preventDefault(), i)) {
                      let e = !1;
                      if (
                        (i({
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
                      s ? "replace" : "push",
                      !1 === a
                        ? p.ScrollBehavior.NoScroll
                        : p.ScrollBehavior.Default,
                      n.current,
                      o,
                      l,
                    );
                  }
                })(t, W, k, C, P, _, O, I);
          },
          onMouseEnter(e) {
            T || "function" != typeof M || M(e),
              T &&
                s.props &&
                "function" == typeof s.props.onMouseEnter &&
                s.props.onMouseEnter(e),
              K && U && (0, h.onNavigationIntent)(e.currentTarget, !0 === R);
          },
          onTouchStart: function (e) {
            T || "function" != typeof L || L(e),
              T &&
                s.props &&
                "function" == typeof s.props.onTouchStart &&
                s.props.onTouchStart(e),
              K && U && (0, h.onNavigationIntent)(e.currentTarget, !0 === R);
          },
        };
      return (
        (0, d.isAbsoluteUrl)(W)
          ? (V.href = W)
          : (T && !S && ("a" !== s.type || "href" in s.props)) ||
            (V.href = (0, f.addBasePath)(W)),
        (a = T
          ? o.default.cloneElement(s, V)
          : (0, i.jsx)("a", { ...A, ...V, children: n })),
        (0, i.jsx)(b.Provider, { value: x, children: a })
      );
    }
    let b = (0, o.createContext)(h.IDLE_LINK_STATUS),
      y = () => (0, o.useContext)(b);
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
          return s;
        },
      });
    let n = e.r(71645);
    function s(e, t) {
      let r = (0, n.useRef)(null),
        s = (0, n.useRef)(null);
      return (0, n.useCallback)(
        (n) => {
          if (null === n) {
            let e = r.current;
            e && ((r.current = null), e());
            let t = s.current;
            t && ((s.current = null), t());
          } else e && (r.current = a(e, n)), t && (s.current = a(t, n));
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
        return o;
      },
      formatWithValidation: function () {
        return c;
      },
      urlObjectKeys: function () {
        return l;
      },
    };
    for (var s in n) Object.defineProperty(r, s, { enumerable: !0, get: n[s] });
    let a = e.r(90809)._(e.r(98183)),
      i = /https?|ftp|gopher|file/;
    function o(e) {
      let { auth: t, hostname: r } = e,
        n = e.protocol || "",
        s = e.pathname || "",
        o = e.hash || "",
        l = e.query || "",
        c = !1;
      (t = t ? encodeURIComponent(t).replace(/%3A/i, ":") + "@" : ""),
        e.host
          ? (c = t + e.host)
          : r &&
            ((c = t + (~r.indexOf(":") ? `[${r}]` : r)),
            e.port && (c += ":" + e.port)),
        l && "object" == typeof l && (l = String(a.urlQueryToSearchParams(l)));
      let u = e.search || (l && `?${l}`) || "";
      return (
        n && !n.endsWith(":") && (n += ":"),
        e.slashes || ((!n || i.test(n)) && !1 !== c)
          ? ((c = "//" + (c || "")), s && "/" !== s[0] && (s = "/" + s))
          : c || (c = ""),
        o && "#" !== o[0] && (o = "#" + o),
        u && "?" !== u[0] && (u = "?" + u),
        (s = s.replace(/[?#]/g, encodeURIComponent)),
        (u = u.replace("#", "%23")),
        `${n}${c}${s}${u}${o}`
      );
    }
    let l = [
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
      return o(e);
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
      s = e.r(52817);
    function a(e) {
      if (!(0, n.isAbsoluteUrl)(e)) return !0;
      try {
        let t = (0, n.getLocationOrigin)(),
          r = new URL(e, t);
        return r.origin === t && (0, s.hasBasePath)(r.pathname);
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
        return x;
      },
      MiddlewareNotFoundError: function () {
        return v;
      },
      MissingStaticPage: function () {
        return k;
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
        return a;
      },
      execOnce: function () {
        return i;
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
        return l;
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
    for (var s in n) Object.defineProperty(r, s, { enumerable: !0, get: n[s] });
    let a = ["CLS", "FCP", "INP", "LCP", "TTFB"];
    function i(e) {
      let t,
        r = !1;
      return (...n) => (r || ((r = !0), (t = e(...n))), t);
    }
    let o = /^[a-zA-Z][a-zA-Z\d+\-.]*?:/,
      l = (e) => {
        let t = e.charCodeAt(0);
        return !!((t >= 65 && t <= 90) || (t >= 97 && t <= 122)) && o.test(e);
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
    class x extends Error {}
    class b extends Error {}
    class y extends Error {
      constructor(e) {
        super(),
          (this.code = "ENOENT"),
          (this.name = "PageNotFoundError"),
          (this.message = `Cannot find module for page: ${e}`);
      }
    }
    class k extends Error {
      constructor(e, t) {
        super(),
          (this.message = `Failed to load static file for page: ${e} ${t}`);
      }
    }
    class v extends Error {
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
  98578,
  (e) => {
    "use strict";
    var t = e.i(43476),
      r = e.i(22016),
      n = e.i(18566),
      s = e.i(71645),
      a = e.i(89664),
      i = e.i(82022),
      o = e.i(58925),
      l = e.i(71962),
      c = e.i(6537),
      u = e.i(56420);
    let d = {
      name: "shield-check",
      size: 24,
      node: [
        [
          "path",
          {
            d: "M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z",
            key: "oel41y",
          },
        ],
        ["path", { d: "m9 12 2 2 4-4", key: "dzmm74" }],
      ],
    };
    d.node;
    let f = (0, u.f)(d);
    var p = e.i(59659),
      h = e.i(48085);
    e.s(
      [
        "AiSettings",
        0,
        function ({ subscriber: e, active: u, keys: d, providers: m }) {
          let g = (0, h.useT)(),
            x = (0, n.useRouter)(),
            [b, y] = (0, s.useState)(null),
            [k, v] = (0, s.useState)(null),
            [j, N] = (0, s.useState)({ apiKey: "", model: "" }),
            [w, S] = (0, s.useState)(null),
            C = async (e, t) => {
              let r = await fetch("/api/settings/ai", {
                  method: e,
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(t),
                }),
                n = await r.json().catch(() => ({}));
              if (!r.ok) throw Error(n.error ?? g("common.requestFailed"));
              return n;
            },
            z = async (e) => {
              y(e), S(null);
              try {
                await C("PATCH", { aiProvider: e }), x.refresh();
              } catch (e) {
                S({ ok: !1, text: e.message });
              } finally {
                y(null);
              }
            },
            P = async (e) => {
              y(e), S(null);
              try {
                await C("POST", {
                  provider: e,
                  apiKey: j.apiKey,
                  model: j.model || m[e].defaultModel,
                }),
                  S({ ok: !0, text: g("settings.keySaved") }),
                  v(null),
                  N({ apiKey: "", model: "" }),
                  x.refresh();
              } catch (e) {
                S({ ok: !1, text: e.message });
              } finally {
                y(null);
              }
            },
            E = async (e) => {
              y(e);
              try {
                await C("DELETE", { provider: e }), x.refresh();
              } finally {
                y(null);
              }
            };
          return (0, t.jsxs)("div", {
            className: "mt-5 space-y-3",
            children: [
              (0, t.jsxs)("button", {
                onClick: () => "default" !== u && z("default"),
                className: `flex w-full items-center gap-3 rounded-xl border-2 p-4 text-left transition ${"default" === u ? "border-ink bg-blue-soft shadow-hard-sm" : "border-ink/20 hover:border-ink"}`,
                children: [
                  (0, t.jsx)("span", {
                    className: `grid size-5 place-items-center rounded-full border-2 border-ink ${"default" === u ? "bg-ink text-white" : ""}`,
                    children:
                      "default" === u &&
                      (0, t.jsx)(a.f, { className: "size-3", strokeWidth: 3 }),
                  }),
                  (0, t.jsxs)("span", {
                    className: "flex-1",
                    children: [
                      (0, t.jsx)("span", {
                        className: "block font-semibold",
                        children: g("settings.default"),
                      }),
                      (0, t.jsx)("span", {
                        className: "text-[13px] text-ink-soft",
                        children: g("settings.defaultSub"),
                      }),
                    ],
                  }),
                  "default" === b &&
                    (0, t.jsx)(l.f, { className: "size-4 animate-spin" }),
                ],
              }),
              !e &&
                (0, t.jsxs)("div", {
                  className:
                    "rounded-xl border-2 border-ink bg-orange-soft p-4",
                  children: [
                    (0, t.jsxs)("p", {
                      className: "flex items-center gap-2 font-semibold",
                      children: [
                        (0, t.jsx)(c.f, { className: "size-4" }),
                        " ",
                        g("settings.lockedTitle"),
                      ],
                    }),
                    (0, t.jsx)("p", {
                      className: "mt-1 text-[13px]",
                      children: g("settings.lockedText"),
                    }),
                    (0, t.jsx)(r.default, {
                      href: "/fiyatlar",
                      className: "btn btn-sm btn-ink mt-3",
                      children: g("common.goPro"),
                    }),
                  ],
                }),
              ["openai", "anthropic", "gemini"].map((r) => {
                let n = d.find((e) => e.provider === r),
                  s = u === r;
                return (0, t.jsxs)(
                  "div",
                  {
                    className: `rounded-xl border-2 p-4 ${s ? "border-ink bg-blue-soft shadow-hard-sm" : "border-ink/20"} ${e ? "" : "pointer-events-none opacity-50"}`,
                    children: [
                      (0, t.jsxs)("div", {
                        className: "flex flex-wrap items-center gap-3",
                        children: [
                          (0, t.jsx)(o.f, { className: "size-4" }),
                          (0, t.jsx)("span", {
                            className: "font-semibold",
                            children: m[r].label,
                          }),
                          n &&
                            (0, t.jsxs)("span", {
                              className: "chip",
                              children: [n.keyHint, " · ", n.model],
                            }),
                          s &&
                            (0, t.jsx)("span", {
                              className: "chip !bg-ink !text-white",
                              children: g("settings.active"),
                            }),
                          (0, t.jsxs)("span", {
                            className: "ml-auto flex gap-2",
                            children: [
                              n &&
                                !s &&
                                (0, t.jsxs)("button", {
                                  onClick: () => z(r),
                                  className: "btn btn-sm btn-blue",
                                  disabled: !!b,
                                  children: [
                                    b === r
                                      ? (0, t.jsx)(l.f, {
                                          className: "size-3.5 animate-spin",
                                        })
                                      : null,
                                    " ",
                                    g("settings.use"),
                                  ],
                                }),
                              (0, t.jsx)("button", {
                                onClick: () => {
                                  v(k === r ? null : r),
                                    N({
                                      apiKey: "",
                                      model: n?.model ?? m[r].defaultModel,
                                    });
                                },
                                className: "btn btn-sm btn-white",
                                children: n
                                  ? g("common.edit")
                                  : g("settings.addKey"),
                              }),
                              n &&
                                (0, t.jsx)("button", {
                                  onClick: () => E(r),
                                  className:
                                    "grid size-[34px] place-items-center rounded-full hover:bg-paper-2",
                                  "aria-label": g("settings.removeKey"),
                                  title: g("settings.removeKey"),
                                  children: (0, t.jsx)(p.f, {
                                    className: "size-4",
                                  }),
                                }),
                            ],
                          }),
                        ],
                      }),
                      n &&
                        (0, t.jsx)("p", {
                          className: "mt-1 pl-7 text-[12px] text-ink-soft",
                          children: g("settings.ownKey"),
                        }),
                      k === r &&
                        (0, t.jsxs)("form", {
                          className:
                            "mt-4 grid gap-3 sm:grid-cols-[1fr_200px_auto]",
                          onSubmit: (e) => {
                            e.preventDefault(), P(r);
                          },
                          children: [
                            (0, t.jsxs)("label", {
                              className: "block",
                              children: [
                                (0, t.jsx)("span", {
                                  className:
                                    "mb-1 block text-[12px] font-semibold",
                                  children: g("settings.apiKey"),
                                }),
                                (0, t.jsx)("input", {
                                  type: "password",
                                  autoComplete: "off",
                                  required: !0,
                                  value: j.apiKey,
                                  onChange: (e) =>
                                    N((t) => ({
                                      ...t,
                                      apiKey: e.target.value,
                                    })),
                                  className:
                                    "field !h-11 font-mono text-[13px]",
                                }),
                              ],
                            }),
                            (0, t.jsxs)("label", {
                              className: "block",
                              children: [
                                (0, t.jsx)("span", {
                                  className:
                                    "mb-1 block text-[12px] font-semibold",
                                  children: g("settings.model"),
                                }),
                                (0, t.jsx)("input", {
                                  required: !0,
                                  value: j.model,
                                  onChange: (e) =>
                                    N((t) => ({ ...t, model: e.target.value })),
                                  className:
                                    "field !h-11 font-mono text-[13px]",
                                }),
                              ],
                            }),
                            (0, t.jsxs)("button", {
                              type: "submit",
                              disabled: b === r,
                              className: "btn btn-ink self-end !h-11",
                              children: [
                                b === r
                                  ? (0, t.jsx)(l.f, {
                                      className: "size-4 animate-spin",
                                    })
                                  : (0, t.jsx)(f, { className: "size-4" }),
                                " ",
                                g("settings.testSave"),
                              ],
                            }),
                            (0, t.jsxs)("a", {
                              href: m[r].docs,
                              target: "_blank",
                              rel: "noreferrer",
                              className:
                                "flex items-center gap-1 text-[12px] font-semibold text-blue sm:col-span-3",
                              children: [
                                g("settings.getKey"),
                                " ",
                                (0, t.jsx)(i.f, { className: "size-3" }),
                              ],
                            }),
                          ],
                        }),
                    ],
                  },
                  r,
                );
              }),
              w &&
                (0, t.jsx)("p", {
                  className: `rounded-xl border-2 p-3 text-[13px] font-medium ${w.ok ? "border-blue bg-blue-soft" : "border-orange bg-orange-soft"}`,
                  children: w.text,
                }),
              (0, t.jsxs)("p", {
                className:
                  "flex items-center gap-1.5 text-[12px] text-ink-soft",
                children: [
                  (0, t.jsx)(f, { className: "size-3.5" }),
                  " ",
                  g("settings.stored"),
                ],
              }),
            ],
          });
        },
      ],
      98578,
    );
  },
  22920,
  (e) => {
    "use strict";
    var t = e.i(43476),
      r = e.i(18566),
      n = e.i(71645),
      s = e.i(89664),
      a = e.i(91511),
      i = e.i(71962),
      o = e.i(68711),
      l = e.i(95187);
    let c = (0, l.createServerReference)(
      "40f1c1d9c3f127bee97459db2b163c722b20861132",
      l.callServer,
      void 0,
      l.findSourceMapURL,
      "setLocaleAction",
    );
    e.s(
      [
        "LanguagePicker",
        0,
        function ({ current: e, variant: l = "menu", tone: u = "light" }) {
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
          let x = (e) => {
            m(!1),
              p(async () => {
                await c(e), d.refresh();
              });
          };
          return "grid" === l
            ? (0, t.jsx)("div", {
                className: "grid grid-cols-2 gap-2 sm:grid-cols-4",
                children: o.H.map((r) =>
                  (0, t.jsxs)(
                    "button",
                    {
                      onClick: () => x(r),
                      className: `flex items-center justify-between gap-2 rounded-xl border-2 px-3 py-2.5 text-[14px] font-semibold transition ${r === e ? "border-ink bg-ink text-white" : "border-ink/20 hover:border-ink"}`,
                      children: [
                        (0, t.jsx)("span", { children: o.I[r].name }),
                        r === e
                          ? f
                            ? (0, t.jsx)(i.f, {
                                className: "size-4 animate-spin",
                              })
                            : (0, t.jsx)(s.f, { className: "size-4" })
                          : (0, t.jsx)("span", {
                              className: "font-mono text-[10px] opacity-60",
                              children: o.I[r].flag,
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
                        ? (0, t.jsx)(i.f, {
                            className: "size-3.5 animate-spin",
                          })
                        : (0, t.jsx)(a.f, { className: "size-3.5" }),
                      " ",
                      o.I[e].flag,
                    ],
                  }),
                  h &&
                    (0, t.jsx)("ul", {
                      role: "listbox",
                      className:
                        "absolute end-0 top-11 z-50 w-44 overflow-hidden rounded-xl border-2 border-ink bg-white py-1 text-ink shadow-hard",
                      children: o.H.map((r) =>
                        (0, t.jsx)(
                          "li",
                          {
                            children: (0, t.jsxs)("button", {
                              role: "option",
                              "aria-selected": r === e,
                              onClick: () => x(r),
                              className:
                                "flex w-full items-center justify-between px-3.5 py-2 text-start text-[14px] hover:bg-paper-2",
                              children: [
                                (0, t.jsx)("span", { children: o.I[r].name }),
                                r === e &&
                                  (0, t.jsx)(s.f, {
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
]);
