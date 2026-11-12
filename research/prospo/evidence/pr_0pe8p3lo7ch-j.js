(globalThis.TURBOPACK || (globalThis.TURBOPACK = [])).push([
  "object" == typeof document ? document.currentScript : void 0,
  393842,
  (e) => {
    "use strict";
    var t = e.i(843476),
      r = e.i(975157);
    e.s([
      "PageContainer",
      0,
      function ({ className: e, ...n }) {
        return (0, t.jsx)("div", {
          "data-slot": "page-container",
          className: (0, r.cn)(
            "mx-auto w-full max-w-6xl px-5 py-6 sm:px-8 sm:py-8",
            e,
          ),
          ...n,
        });
      },
      "PageHeader",
      0,
      function ({ title: e, description: n, actions: s, className: i }) {
        return (0, t.jsxs)("div", {
          "data-slot": "page-header",
          className: (0, r.cn)(
            "flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-center sm:justify-between",
            i,
          ),
          children: [
            (0, t.jsxs)("div", {
              className: "min-w-0",
              children: [
                (0, t.jsx)("h1", {
                  className:
                    "text-xl font-semibold tracking-tight text-foreground",
                  children: e,
                }),
                n &&
                  (0, t.jsx)("p", {
                    className: "mt-1 text-sm text-muted-foreground",
                    children: n,
                  }),
              ],
            }),
            s &&
              (0, t.jsx)("div", {
                className: "flex flex-shrink-0 items-center gap-2",
                children: s,
              }),
          ],
        });
      },
    ]);
  },
  394604,
  (e) => {
    "use strict";
    var t = e.i(843476),
      r = e.i(532181);
    e.i(247167);
    var n = e.i(571164),
      s = e.i(138544),
      i = e.i(271645);
    let a = {
      hidden: { opacity: 0, y: 14 },
      visible: (e = 0) => ({
        opacity: 1,
        y: 0,
        transition: {
          duration: 0.5,
          delay: 0.05 * e,
          ease: [0.22, 1, 0.36, 1],
        },
      }),
    };
    e.s(
      [
        "Reveal",
        0,
        function ({ children: e, i: l = 0, className: o }) {
          let c = (function () {
            n.hasReducedMotionListener.current ||
              (0, s.initPrefersReducedMotion)();
            let [e] = (0, i.useState)(n.prefersReducedMotion.current);
            return e;
          })();
          return (0, t.jsx)(r.motion.div, {
            custom: l,
            variants: a,
            initial: !c && "hidden",
            animate: "visible",
            className: o,
            children: e,
          });
        },
        "cardLift",
        0,
        "transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_34px_-20px_rgba(37,99,235,0.4)]",
      ],
      394604,
    );
  },
  515288,
  (e) => {
    "use strict";
    var t = e.i(843476),
      r = e.i(975157);
    e.s([
      "Card",
      0,
      function ({ className: e, ...n }) {
        return (0, t.jsx)("div", {
          "data-slot": "card",
          className: (0, r.cn)(
            "rounded-xl border border-border bg-card text-card-foreground shadow-sm",
            e,
          ),
          ...n,
        });
      },
    ]);
  },
  921638,
  (e) => {
    "use strict";
    let t = {
        credits_100: {
          kind: "credits",
          amount: 100,
          price: 15,
          label: "100 AI credits",
        },
        credits_500: {
          kind: "credits",
          amount: 500,
          price: 59,
          label: "500 AI credits",
        },
        leads_1000: {
          kind: "leads",
          amount: 1e3,
          price: 19,
          label: "1,000 leads",
        },
      },
      r = Object.keys(t).filter((e) => "credits" === t[e].kind);
    e.s([
      "CREDIT_TOPUPS",
      0,
      r,
      "PLANS",
      0,
      {
        starter: { price: 29, credits: 50, leads: 300, websites: 10 },
        pro: { price: 99, credits: 200, leads: 2e3, websites: 50 },
        business: { price: 500, credits: 1e6, leads: 1e6, websites: 1e6 },
        agency: { price: 199, credits: 600, leads: 1e4, websites: 200 },
      },
      "PLAN_META",
      0,
      {
        starter: {
          tagline: "For freelancers getting their first clients",
          features: [
            "300 leads / month",
            "10 websites",
            "50 AI credits",
            "Google Maps scrape",
            "WhatsApp outreach",
            "Studio editor",
          ],
        },
        pro: {
          tagline: "For running a real agency",
          features: [
            "2,000 leads / month",
            "50 websites",
            "200 AI credits",
            "Custom domains",
            "Lead CSV export",
            "Everything in Starter",
          ],
        },
        business: {
          tagline: "Unlimited, for high-volume agencies",
          features: [
            "Unlimited leads",
            "Unlimited websites",
            "Unlimited AI credits",
            "Custom domains",
            "Priority generation",
            "Everything in Pro",
          ],
        },
      },
      "SELLABLE_PLANS",
      0,
      ["starter", "pro", "business"],
      "TOPUPS",
      0,
      t,
      "TRIAL_DAYS",
      0,
      7,
      "TRIAL_LIMITS",
      0,
      { credits: 5, leads: 2, websites: 1 },
      "estimateEditCost",
      0,
      function (e) {
        let t = (e || "").toLowerCase();
        return /\b(redesign|rebuild|rewrite|revamp|overhaul|regenerate|from scratch|whole|entire|complete|everything)\b/.test(
          t,
        ) ||
          (/\b(add|create|insert|build|include|generate|put in|new)\b/.test(
            t,
          ) &&
            /\b(section|gallery|page|form|testimonials?|pricing|faq|team|hero|footer|header|nav(?:bar)?|menu|blog|portfolio|reviews?|banner|carousel|slider)\b/.test(
              t,
            ))
          ? { cost: 3, tier: "major", label: "new section or major change" }
          : /\b(add|insert|create|remove|delete|move|rearrange|restructure|reorder|duplicate|replace)\b/.test(
                t,
              )
            ? { cost: 2, tier: "moderate", label: "structural edit" }
            : { cost: 1, tier: "minor", label: "quick tweak" };
      },
      "isUnlimited",
      0,
      function (e) {
        return e >= 1e6;
      },
    ]);
  },
  630628,
  (e) => {
    "use strict";
    var t = e.i(271645);
    let r = {};
    e.s([
      "useRefWithInit",
      0,
      function (e, n) {
        let s = t.useRef(r);
        return s.current === r && (s.current = e(n)), s;
      },
    ]);
  },
  119805,
  222522,
  367805,
  (e) => {
    "use strict";
    function t(e, t) {
      return e && !t ? e : !e && t ? t : e || t ? { ...e, ...t } : void 0;
    }
    e.s(["mergeObjects", 0, t], 222522);
    let r = {};
    function n(e) {
      return a(e)
        ? { ...l(e, r) }
        : (function (e) {
            let t = { ...e };
            for (let e in t) {
              let r = t[e];
              i(e, r) && (t[e] = o(r));
            }
            return t;
          })(e);
    }
    function s(e, r) {
      return a(r)
        ? l(r, e)
        : (function (e, r) {
            if (!r) return e;
            for (let n in r) {
              let s = r[n];
              switch (n) {
                case "style":
                  e[n] = t(e.style, s);
                  break;
                case "className":
                  e[n] = u(e.className, s);
                  break;
                default:
                  i(n, s)
                    ? (e[n] = (function (e, t) {
                        return t
                          ? e
                            ? (...r) => {
                                let n = r[0];
                                if (d(n)) {
                                  c(n);
                                  let s = t(...r);
                                  return (
                                    n.baseUIHandlerPrevented || e?.(...r), s
                                  );
                                }
                                let s = t(...r);
                                return e?.(...r), s;
                              }
                            : o(t)
                          : e;
                      })(e[n], s))
                    : (e[n] = s);
              }
            }
            return e;
          })(e, r);
    }
    function i(e, t) {
      let r = e.charCodeAt(0),
        n = e.charCodeAt(1),
        s = e.charCodeAt(2);
      return (
        111 === r &&
        110 === n &&
        s >= 65 &&
        s <= 90 &&
        ("function" == typeof t || void 0 === t)
      );
    }
    function a(e) {
      return "function" == typeof e;
    }
    function l(e, t) {
      return a(e) ? e(t) : (e ?? r);
    }
    function o(e) {
      return e
        ? (...t) => {
            let r = t[0];
            return d(r) && c(r), e(...t);
          }
        : e;
    }
    function c(e) {
      return (
        (e.preventBaseUIHandler = () => {
          e.baseUIHandlerPrevented = !0;
        }),
        e
      );
    }
    function u(e, t) {
      return t ? (e ? t + " " + e : t) : e;
    }
    function d(e) {
      return null != e && "object" == typeof e && "nativeEvent" in e;
    }
    e.s(
      [
        "makeEventPreventable",
        0,
        c,
        "mergeClassNames",
        0,
        u,
        "mergeProps",
        0,
        function (e, t, r, i, a) {
          if (!r && !i && !a && !e) return n(t);
          let l = n(e);
          return (
            t && (l = s(l, t)),
            r && (l = s(l, r)),
            i && (l = s(l, i)),
            a && (l = s(l, a)),
            l
          );
        },
        "mergePropsN",
        0,
        function (e) {
          if (0 === e.length) return r;
          if (1 === e.length) return n(e[0]);
          let t = n(e[0]);
          for (let r = 1; r < e.length; r += 1) t = s(t, e[r]);
          return t;
        },
      ],
      119805,
    );
    let f = function (e, ...t) {
      let r = new URL("https://base-ui.com/production-error");
      return (
        r.searchParams.set("code", e.toString()),
        t.forEach((e) => r.searchParams.append("args[]", e)),
        `Base UI error #${e}; visit ${r} for the full message.`
      );
    };
    e.s(["default", 0, f], 367805);
  },
  269095,
  35423,
  417514,
  225913,
  (e) => {
    "use strict";
    e.i(247167);
    var t = e.i(367805),
      r = e.i(271645),
      n = e.i(630628);
    function s(e, t, r, s) {
      var l, o, c, u, d;
      let f = (0, n.useRefWithInit)(i).current;
      return (
        (l = f),
        (o = e),
        (c = t),
        (u = r),
        (d = s),
        (l.refs[0] !== o ||
          l.refs[1] !== c ||
          l.refs[2] !== u ||
          l.refs[3] !== d) &&
          a(f, [e, t, r, s]),
        f.callback
      );
    }
    function i() {
      return { callback: null, cleanup: null, refs: [] };
    }
    function a(e, t) {
      if (((e.refs = t), t.every((e) => null == e))) {
        e.callback = null;
        return;
      }
      e.callback = (r) => {
        if ((e.cleanup && (e.cleanup(), (e.cleanup = null)), null != r)) {
          let n = Array(t.length).fill(null);
          for (let e = 0; e < t.length; e += 1) {
            let s = t[e];
            if (null != s)
              switch (typeof s) {
                case "function": {
                  let t = s(r);
                  "function" == typeof t && (n[e] = t);
                  break;
                }
                case "object":
                  s.current = r;
              }
          }
          e.cleanup = () => {
            for (let e = 0; e < t.length; e += 1) {
              let r = t[e];
              if (null != r)
                switch (typeof r) {
                  case "function": {
                    let t = n[e];
                    "function" == typeof t ? t() : r(null);
                    break;
                  }
                  case "object":
                    r.current = null;
                }
            }
          };
        }
      };
    }
    let l = parseInt(r.version, 10);
    function o(e) {
      return l >= e;
    }
    function c(e) {
      if (!r.isValidElement(e)) return null;
      let t = e.props;
      return (o(19) ? t?.ref : e.ref) ?? null;
    }
    e.s(["isReactVersionAtLeast", 0, o], 35423);
    var u = e.i(222522);
    Object.freeze([]);
    let d = Object.freeze({});
    e.s(["EMPTY_OBJECT", 0, d, "NOOP", 0, function () {}], 417514);
    var f = e.i(119805);
    let m = Symbol.for("react.lazy");
    e.s(
      [
        "useRenderElement",
        0,
        function (e, l, o = {}) {
          let p = l.render,
            g = (function (e, t = {}) {
              var r, l, o, m;
              let { className: p, style: g, render: b } = e,
                {
                  state: x = d,
                  ref: h,
                  props: v,
                  stateAttributesMapping: y,
                  enabled: w = !0,
                } = t,
                j = w ? ("function" == typeof p ? p(x) : p) : void 0,
                N = w ? ("function" == typeof g ? g(x) : g) : void 0,
                k = w
                  ? (function (e, t) {
                      let r = {};
                      for (let n in e) {
                        let s = e[n];
                        if (t?.hasOwnProperty(n)) {
                          let e = t[n](s);
                          null != e && Object.assign(r, e);
                          continue;
                        }
                        !0 === s
                          ? (r[`data-${n.toLowerCase()}`] = "")
                          : s && (r[`data-${n.toLowerCase()}`] = s.toString());
                      }
                      return r;
                    })(x, y)
                  : d,
                S =
                  w && v
                    ? Array.isArray((l = v))
                      ? (0, f.mergePropsN)(l)
                      : (0, f.mergeProps)(void 0, l)
                    : void 0,
                C = w ? ((0, u.mergeObjects)(k, S) ?? {}) : d;
              if ("u" > typeof document)
                if (w)
                  if (Array.isArray(h)) {
                    let e;
                    (r = [C.ref, c(b), ...h]),
                      (o = e = (0, n.useRefWithInit)(i).current),
                      (m = r),
                      (o.refs.length !== m.length ||
                        o.refs.some((e, t) => e !== m[t])) &&
                        a(e, r),
                      (C.ref = e.callback);
                  } else C.ref = s(C.ref, c(b), h);
                else s(null, null);
              return w
                ? (void 0 !== j &&
                    (C.className = (0, f.mergeClassNames)(C.className, j)),
                  void 0 !== N && (C.style = (0, u.mergeObjects)(C.style, N)),
                  C)
                : d;
            })(l, o);
          return !1 === o.enabled
            ? null
            : (function (e, n, s, i) {
                if (n) {
                  if ("function" == typeof n) return n(s, i);
                  let e = (0, f.mergeProps)(s, n.props);
                  e.ref = s.ref;
                  let t = n;
                  return (
                    t?.$$typeof === m && (t = r.Children.toArray(n)[0]),
                    r.cloneElement(t, e)
                  );
                }
                if (e && "string" == typeof e) {
                  var a, l;
                  return (
                    (a = e),
                    (l = s),
                    "button" === a
                      ? (0, r.createElement)("button", {
                          type: "button",
                          ...l,
                          key: l.key,
                        })
                      : "img" === a
                        ? (0, r.createElement)("img", {
                            alt: "",
                            ...l,
                            key: l.key,
                          })
                        : r.createElement(a, l)
                  );
                }
                throw Error((0, t.default)(8));
              })(e, p, g, o.state ?? d);
        },
      ],
      269095,
    );
    var p = e.i(207670);
    let g = (e) => ("boolean" == typeof e ? `${e}` : 0 === e ? "0" : e),
      b = p.clsx;
    e.s(
      [
        "cva",
        0,
        (e, t) => (r) => {
          var n;
          if ((null == t ? void 0 : t.variants) == null)
            return b(
              e,
              null == r ? void 0 : r.class,
              null == r ? void 0 : r.className,
            );
          let { variants: s, defaultVariants: i } = t,
            a = Object.keys(s).map((e) => {
              let t = null == r ? void 0 : r[e],
                n = null == i ? void 0 : i[e];
              if (null === t) return null;
              let a = g(t) || g(n);
              return s[e][a];
            }),
            l =
              r &&
              Object.entries(r).reduce((e, t) => {
                let [r, n] = t;
                return void 0 === n || (e[r] = n), e;
              }, {});
          return b(
            e,
            a,
            null == t || null == (n = t.compoundVariants)
              ? void 0
              : n.reduce((e, t) => {
                  let { class: r, className: n, ...s } = t;
                  return Object.entries(s).every((e) => {
                    let [t, r] = e;
                    return Array.isArray(r)
                      ? r.includes({ ...i, ...l }[t])
                      : { ...i, ...l }[t] === r;
                  })
                    ? [...e, r, n]
                    : e;
                }, []),
            null == r ? void 0 : r.class,
            null == r ? void 0 : r.className,
          );
        },
      ],
      225913,
    );
  },
  519455,
  229315,
  493733,
  676477,
  500977,
  (e) => {
    "use strict";
    let t;
    var r = e.i(843476);
    e.i(247167);
    var n = e.i(271645);
    function s() {
      return "u" > typeof window;
    }
    function i(e) {
      return o(e) ? (e.nodeName || "").toLowerCase() : "#document";
    }
    function a(e) {
      var t;
      return (
        (null == e || null == (t = e.ownerDocument) ? void 0 : t.defaultView) ||
        window
      );
    }
    function l(e) {
      var t;
      return null ==
        (t = (o(e) ? e.ownerDocument : e.document) || window.document)
        ? void 0
        : t.documentElement;
    }
    function o(e) {
      return !!s() && (e instanceof Node || e instanceof a(e).Node);
    }
    function c(e) {
      return !!s() && (e instanceof Element || e instanceof a(e).Element);
    }
    function u(e) {
      return (
        !!s() && (e instanceof HTMLElement || e instanceof a(e).HTMLElement)
      );
    }
    function d(e) {
      return (
        !(!s() || "u" < typeof ShadowRoot) &&
        (e instanceof ShadowRoot || e instanceof a(e).ShadowRoot)
      );
    }
    function f(e) {
      let { overflow: t, overflowX: r, overflowY: n, display: s } = y(e);
      return (
        /auto|scroll|overlay|hidden|clip/.test(t + n + r) &&
        "inline" !== s &&
        "contents" !== s
      );
    }
    function m(e) {
      try {
        if (e.matches(":popover-open")) return !0;
      } catch (e) {}
      try {
        return e.matches(":modal");
      } catch (e) {
        return !1;
      }
    }
    let p = /transform|translate|scale|rotate|perspective|filter/,
      g = /paint|layout|strict|content/,
      b = (e) => !!e && "none" !== e;
    function x(e) {
      let t = c(e) ? y(e) : e;
      return (
        b(t.transform) ||
        b(t.translate) ||
        b(t.scale) ||
        b(t.rotate) ||
        b(t.perspective) ||
        (!h() && (b(t.backdropFilter) || b(t.filter))) ||
        p.test(t.willChange || "") ||
        g.test(t.contain || "")
      );
    }
    function h() {
      return (
        null == t &&
          (t =
            "u" > typeof CSS &&
            CSS.supports &&
            CSS.supports("-webkit-backdrop-filter", "none")),
        t
      );
    }
    function v(e) {
      return /^(html|body|#document)$/.test(i(e));
    }
    function y(e) {
      return a(e).getComputedStyle(e);
    }
    function w(e) {
      if ("html" === i(e)) return e;
      let t = e.assignedSlot || e.parentNode || (d(e) && e.host) || l(e);
      return d(t) ? t.host : t;
    }
    function j(e) {
      return e.parent && Object.getPrototypeOf(e.parent)
        ? e.frameElement
        : null;
    }
    e.s(
      [
        "getComputedStyle",
        0,
        y,
        "getContainingBlock",
        0,
        function (e) {
          let t = w(e);
          for (; u(t) && !v(t); ) {
            if (x(t)) return t;
            if (m(t)) break;
            t = w(t);
          }
          return null;
        },
        "getDocumentElement",
        0,
        l,
        "getFrameElement",
        0,
        j,
        "getNodeName",
        0,
        i,
        "getNodeScroll",
        0,
        function (e) {
          return c(e)
            ? { scrollLeft: e.scrollLeft, scrollTop: e.scrollTop }
            : { scrollLeft: e.scrollX, scrollTop: e.scrollY };
        },
        "getOverflowAncestors",
        0,
        function e(t, r, n) {
          var s;
          void 0 === r && (r = []), void 0 === n && (n = !0);
          let i = (function e(t) {
              let r = w(t);
              return v(r)
                ? t.ownerDocument
                  ? t.ownerDocument.body
                  : t.body
                : u(r) && f(r)
                  ? r
                  : e(r);
            })(t),
            l = i === (null == (s = t.ownerDocument) ? void 0 : s.body),
            o = a(i);
          if (!l) return r.concat(i, e(i, [], n));
          {
            let t = j(o);
            return r.concat(
              o,
              o.visualViewport || [],
              f(i) ? i : [],
              t && n ? e(t) : [],
            );
          }
        },
        "getParentNode",
        0,
        w,
        "getWindow",
        0,
        a,
        "isContainingBlock",
        0,
        x,
        "isElement",
        0,
        c,
        "isHTMLElement",
        0,
        u,
        "isLastTraversableNode",
        0,
        v,
        "isNode",
        0,
        o,
        "isOverflowElement",
        0,
        f,
        "isShadowRoot",
        0,
        d,
        "isTableElement",
        0,
        function (e) {
          return /^(table|td|th)$/.test(i(e));
        },
        "isTopLayer",
        0,
        m,
        "isWebKit",
        0,
        h,
      ],
      229315,
    );
    let N = { ...n };
    e.s(["SafeReact", 0, N], 493733);
    var k = e.i(630628);
    let S = N.useInsertionEffect,
      C = S && S !== N.useLayoutEffect ? S : (e) => e();
    function P(e) {
      let t = (0, k.useRefWithInit)(_).current;
      return (t.next = e), C(t.effect), t.trampoline;
    }
    function _() {
      let e = {
        next: void 0,
        callback: E,
        trampoline: (...t) => e.callback?.(...t),
        effect: () => {
          e.callback = e.next;
        },
      };
      return e;
    }
    function E() {}
    e.s(["useStableCallback", 0, P], 676477);
    let T = "u" > typeof document ? n.useLayoutEffect : () => {};
    e.s(["useIsoLayoutEffect", 0, T], 500977);
    var L = e.i(119805),
      A = e.i(367805);
    let O = n.createContext(void 0);
    function R(e) {
      return u(e) && "BUTTON" === e.tagName;
    }
    var I = e.i(269095);
    let U = n.forwardRef(function (e, t) {
      let {
          render: r,
          className: s,
          disabled: i = !1,
          focusableWhenDisabled: a = !1,
          nativeButton: l = !0,
          style: o,
          ...c
        } = e,
        { getButtonProps: u, buttonRef: d } = (function (e = {}) {
          let {
              disabled: t = !1,
              focusableWhenDisabled: r,
              tabIndex: s = 0,
              native: i = !0,
              composite: a,
            } = e,
            l = n.useRef(null),
            o = (function (e = !1) {
              let t = n.useContext(O);
              if (void 0 === t && !e) throw Error((0, A.default)(16));
              return t;
            })(!0),
            c = a ?? void 0 !== o,
            { props: u } = (function (e) {
              let {
                  focusableWhenDisabled: t,
                  disabled: r,
                  composite: s = !1,
                  tabIndex: i = 0,
                  isNativeButton: a,
                } = e,
                l = s && !1 !== t,
                o = s && !1 === t;
              return {
                props: n.useMemo(() => {
                  let e = {
                    onKeyDown(e) {
                      r && t && "Tab" !== e.key && e.preventDefault();
                    },
                  };
                  return (
                    s ||
                      ((e.tabIndex = i), !a && r && (e.tabIndex = t ? i : -1)),
                    ((a && (t || l)) || (!a && r)) && (e["aria-disabled"] = r),
                    a && (!t || o) && (e.disabled = r),
                    e
                  );
                }, [s, r, t, l, o, a, i]),
              };
            })({
              focusableWhenDisabled: r,
              disabled: t,
              composite: c,
              tabIndex: s,
              isNativeButton: i,
            }),
            d = n.useCallback(() => {
              let e = l.current;
              R(e) &&
                c &&
                t &&
                void 0 === u.disabled &&
                e.disabled &&
                (e.disabled = !1);
            }, [t, u.disabled, c]);
          return (
            T(d, [d]),
            {
              getButtonProps: n.useCallback(
                (e = {}) => {
                  let {
                    onClick: r,
                    onMouseDown: n,
                    onKeyUp: s,
                    onKeyDown: a,
                    onPointerDown: l,
                    ...o
                  } = e;
                  return (0, L.mergeProps)(
                    {
                      onClick(e) {
                        t ? e.preventDefault() : r?.(e);
                      },
                      onMouseDown(e) {
                        t || n?.(e);
                      },
                      onKeyDown(e) {
                        var n;
                        if (
                          t ||
                          ((0, L.makeEventPreventable)(e),
                          a?.(e),
                          e.baseUIHandlerPrevented)
                        )
                          return;
                        let s = e.target === e.currentTarget,
                          l = e.currentTarget,
                          o = R(l),
                          u =
                            !i && ((n = l), !!(n?.tagName === "A" && n?.href)),
                          d = s && (i ? o : !u),
                          f = "Enter" === e.key,
                          m = " " === e.key,
                          p = l.getAttribute("role"),
                          g =
                            p?.startsWith("menuitem") ||
                            "option" === p ||
                            "gridcell" === p;
                        if (s && c && m) {
                          if (e.defaultPrevented && g) return;
                          e.preventDefault(),
                            u || (i && o)
                              ? (l.click(), e.preventBaseUIHandler())
                              : d && (r?.(e), e.preventBaseUIHandler());
                          return;
                        }
                        d &&
                          (!i && (m || f) && e.preventDefault(),
                          !i && f && r?.(e));
                      },
                      onKeyUp(e) {
                        t ||
                          (((0, L.makeEventPreventable)(e),
                          s?.(e),
                          e.target === e.currentTarget &&
                            i &&
                            c &&
                            R(e.currentTarget) &&
                            " " === e.key)
                            ? e.preventDefault()
                            : !e.baseUIHandlerPrevented &&
                              (e.target !== e.currentTarget ||
                                i ||
                                c ||
                                " " !== e.key ||
                                r?.(e)));
                      },
                      onPointerDown(e) {
                        t ? e.preventDefault() : l?.(e);
                      },
                    },
                    i ? { type: "button" } : { role: "button" },
                    u,
                    o,
                  );
                },
                [t, u, c, i],
              ),
              buttonRef: P((e) => {
                (l.current = e), d();
              }),
            }
          );
        })({ disabled: i, focusableWhenDisabled: a, native: l });
      return (0, I.useRenderElement)("button", e, {
        state: { disabled: i },
        ref: [t, d],
        props: [c, u],
      });
    });
    var z = e.i(225913),
      D = e.i(975157);
    let B = (0, z.cva)(
      "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
      {
        variants: {
          variant: {
            default: "bg-primary text-primary-foreground hover:bg-primary/80",
            outline:
              "border-border bg-background hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
            secondary:
              "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
            ghost:
              "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
            destructive:
              "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40",
            link: "text-primary underline-offset-4 hover:underline",
          },
          size: {
            default:
              "h-8 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
            xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
            sm: "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
            lg: "h-9 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
            icon: "size-8",
            "icon-xs":
              "size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
            "icon-sm":
              "size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
            "icon-lg": "size-9",
          },
        },
        defaultVariants: { variant: "default", size: "default" },
      },
    );
    e.s(
      [
        "Button",
        0,
        function ({
          className: e,
          variant: t = "default",
          size: n = "default",
          ...s
        }) {
          return (0, r.jsx)(U, {
            "data-slot": "button",
            className: (0, D.cn)(B({ variant: t, size: n, className: e })),
            ...s,
          });
        },
      ],
      519455,
    );
  },
  621724,
  (e) => {
    "use strict";
    function t() {
      return "u" > typeof window;
    }
    function r() {
      return (t() ? window.vam : "production") || "production";
    }
    function n() {
      return "production" === r();
    }
    e.s([
      "track",
      0,
      function (e, s, i) {
        var a, l;
        if (!t()) {
          let e =
            "[Vercel Web Analytics] Please import `track` from `@vercel/analytics/server` when using this function in a server environment";
          if (n()) console.warn(e);
          else throw Error(e);
          return;
        }
        if (!s) {
          null == (a = window.va) ||
            a.call(window, "event", { name: e, options: i });
          return;
        }
        try {
          let t = (function (e, t) {
            if (!e) return;
            let r = e,
              n = [];
            for (let [s, i] of Object.entries(e))
              "object" == typeof i &&
                null !== i &&
                (t.strip
                  ? (r = (function (e, { [e]: t, ...r }) {
                      return r;
                    })(s, r))
                  : n.push(s));
            if (n.length > 0 && !t.strip)
              throw Error(
                `The following properties are not valid: ${n.join(", ")}. Only strings, numbers, booleans, and null are allowed.`,
              );
            return r;
          })(s, { strip: n() });
          null == (l = window.va) ||
            l.call(window, "event", { name: e, data: t, options: i });
        } catch (e) {
          e instanceof Error && "development" === r() && console.error(e);
        }
      },
    ]);
  },
  730997,
  (e) => {
    "use strict";
    var t = e.i(843476),
      r = e.i(271645),
      n = e.i(333815),
      s = e.i(618566),
      i = e.i(921638);
    function a({ used: e, total: r, label: n }) {
      let s = (0, i.isUnlimited)(r),
        l = s ? 0 : r > 0 ? Math.min((e / r) * 100, 100) : 0;
      return (0, t.jsxs)("div", {
        children: [
          (0, t.jsxs)("div", {
            className: "flex items-center justify-between text-sm mb-1.5",
            children: [
              (0, t.jsx)("span", {
                className: "text-foreground font-medium",
                children: n,
              }),
              (0, t.jsx)("span", {
                className: "text-muted-foreground",
                children: s
                  ? `${e.toLocaleString()} used \xb7 Unlimited`
                  : `${e.toLocaleString()} / ${r.toLocaleString()}`,
              }),
            ],
          }),
          (0, t.jsx)("div", {
            className: "w-full h-2.5 bg-muted rounded-full overflow-hidden",
            children: (0, t.jsx)("div", {
              className: `h-full rounded-full transition-all duration-500 ${l >= 90 ? "bg-destructive" : l >= 70 ? "bg-warning" : "bg-primary"}`,
              style: { width: `${l}%` },
            }),
          }),
        ],
      });
    }
    function l({ planSlug: e, planStatus: r }) {
      let n = i.PLANS[e],
        s = (e) => ((0, i.isUnlimited)(e) ? "Unlimited" : e.toLocaleString()),
        a = [
          { label: "Credits", value: s(n.credits) },
          { label: "Leads", value: s(n.leads) },
          { label: "Websites", value: s(n.websites) },
        ];
      return (0, t.jsxs)("div", {
        className:
          "relative mb-6 overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 to-blue-800 p-6 text-white shadow-[0_24px_60px_-34px_rgba(37,99,235,0.7)]",
        children: [
          (0, t.jsx)("div", {
            className:
              "pointer-events-none absolute inset-0 bg-[radial-gradient(120%_120%_at_100%_0%,rgba(255,255,255,0.18),transparent_50%)]",
          }),
          (0, t.jsx)("div", {
            className:
              "pointer-events-none absolute inset-0 opacity-[0.1] [background-image:linear-gradient(rgba(255,255,255,0.6)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.6)_1px,transparent_1px)] [background-size:22px_22px]",
          }),
          (0, t.jsxs)("div", {
            className: "relative flex items-start justify-between gap-4",
            children: [
              (0, t.jsxs)("div", {
                children: [
                  (0, t.jsx)("span", {
                    className:
                      "text-xs font-medium uppercase tracking-[0.14em] text-blue-100",
                    children: "Current plan",
                  }),
                  (0, t.jsx)("h2", {
                    className:
                      "mt-1 text-2xl font-bold capitalize tracking-tight",
                    children: e,
                  }),
                  (0, t.jsxs)("p", {
                    className: "mt-0.5 text-sm text-blue-100",
                    children: ["$", n.price, "/mo"],
                  }),
                ],
              }),
              (0, t.jsx)("span", {
                className:
                  "rounded-full bg-white/15 px-3 py-1 text-xs font-semibold capitalize ring-1 ring-inset ring-white/25",
                children: r,
              }),
            ],
          }),
          (0, t.jsx)("div", {
            className:
              "relative mt-6 grid grid-cols-3 gap-4 border-t border-white/15 pt-4",
            children: a.map((e) =>
              (0, t.jsxs)(
                "div",
                {
                  children: [
                    (0, t.jsx)("p", {
                      className: "font-mono text-lg font-semibold tabular-nums",
                      children: e.value,
                    }),
                    (0, t.jsx)("p", {
                      className:
                        "text-[11px] uppercase tracking-wide text-blue-200",
                      children: e.label,
                    }),
                  ],
                },
                e.label,
              ),
            ),
          }),
        ],
      });
    }
    function o({ transactions: e }) {
      return 0 === e.length
        ? (0, t.jsx)("div", {
            className: "px-6 py-8 text-center text-sm text-muted-foreground",
            children: "No transactions yet.",
          })
        : (0, t.jsx)("div", {
            className: "divide-y divide-border",
            children: e.map((e) =>
              (0, t.jsxs)(
                "div",
                {
                  className:
                    "px-6 py-3 flex items-center justify-between text-sm",
                  children: [
                    (0, t.jsxs)("div", {
                      className: "flex items-center gap-3",
                      children: [
                        (0, t.jsx)("span", {
                          className: `w-2 h-2 rounded-full ${e.amount > 0 ? "bg-success" : "bg-primary"}`,
                        }),
                        (0, t.jsxs)("div", {
                          children: [
                            (0, t.jsx)("p", {
                              className:
                                "text-foreground font-medium capitalize",
                              children: e.action_type.replace(/_/g, " "),
                            }),
                            e.description &&
                              (0, t.jsx)("p", {
                                className: "text-muted-foreground text-xs",
                                children: e.description,
                              }),
                          ],
                        }),
                      ],
                    }),
                    (0, t.jsxs)("div", {
                      className: "text-right",
                      children: [
                        (0, t.jsxs)("span", {
                          className: `font-mono font-medium ${e.amount > 0 ? "text-success" : "text-foreground"}`,
                          children: [e.amount > 0 ? "+" : "", e.amount],
                        }),
                        (0, t.jsx)("p", {
                          className: "text-xs text-muted-foreground",
                          children: new Date(e.created_at).toLocaleDateString(),
                        }),
                      ],
                    }),
                  ],
                },
                e.id,
              ),
            ),
          });
    }
    var c = e.i(393842),
      u = e.i(515288),
      d = e.i(519455),
      f = e.i(394604),
      m = e.i(621724),
      p = e.i(870387),
      g = e.i(328623);
    e.s(
      [
        "default",
        0,
        function () {
          let [e, b] = (0, r.useState)(null),
            [x, h] = (0, r.useState)(null),
            [v, y] = (0, r.useState)(!0),
            [w, j] = (0, r.useState)(!1),
            [N, k] = (0, r.useState)(null),
            [S, C] = (0, r.useState)(!1),
            [P, _] = (0, r.useState)(!1),
            [E, T] = (0, r.useState)(null),
            [L, A] = (0, r.useState)(null),
            O = (0, s.useRouter)(),
            R = (0, r.useRef)(null),
            I = R.current ?? (R.current = (0, n.createClient)());
          (0, r.useEffect)(() => {
            let e = new URLSearchParams(window.location.search);
            "success" === e.get("checkout") &&
              (C(!0), (0, m.track)("checkout_success")),
              "success" === e.get("topup") &&
                (_(!0), (0, m.track)("topup_success"));
          }, []);
          let U = async (e) => {
            T(e), A(null);
            try {
              let t = await fetch("/api/stripe/topup", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ pack: e }),
                }),
                r = await t.json();
              if (!t.ok || !r.url)
                throw Error(r?.error || "Could not start checkout.");
              window.location.href = r.url;
            } catch (e) {
              A(e?.message || "Could not start checkout."), T(null);
            }
          };
          (0, r.useEffect)(() => {
            I.auth.getUser().then(({ data: e }) => {
              if (!e.user) return O.push("/login");
              b(e.user);
            });
          }, []),
            (0, r.useEffect)(() => {
              e &&
                fetch("/api/billing/usage?transactions=1")
                  .then((e) => e.json())
                  .then((e) => {
                    h(e), y(!1);
                  })
                  .catch(() => y(!1));
            }, [e]);
          let z = async () => {
            j(!0), k(null);
            try {
              let e = await fetch("/api/stripe/portal", { method: "POST" }),
                t = await e.json();
              if (!e.ok || !t.url)
                throw Error(t?.error || "Could not open billing.");
              window.location.href = t.url;
            } catch (e) {
              k(e?.message || "Could not open billing."), j(!1);
            }
          };
          if (v)
            return (0, t.jsx)(c.PageContainer, {
              className: "max-w-3xl",
              children: (0, t.jsx)("div", {
                className:
                  "w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin",
              }),
            });
          if (!x)
            return (0, t.jsx)(c.PageContainer, {
              className: "max-w-3xl",
              children: (0, t.jsx)("p", {
                className: "text-muted-foreground",
                children: "Failed to load billing info.",
              }),
            });
          let D = x.plan,
            B = i.PLANS[D];
          return (0, t.jsxs)(c.PageContainer, {
            className: "max-w-3xl",
            children: [
              (0, t.jsx)(c.PageHeader, {
                title: "Billing & usage",
                description: "Manage your plan and monitor usage",
                className: "mb-8",
              }),
              S &&
                (0, t.jsxs)("div", {
                  className:
                    "mb-6 flex items-start gap-3 rounded-xl border border-success/30 bg-success/10 p-4 text-sm text-success",
                  role: "status",
                  children: [
                    (0, t.jsx)(g.Sparkles, {
                      className: "mt-0.5 size-5 shrink-0",
                    }),
                    (0, t.jsxs)("div", {
                      children: [
                        (0, t.jsx)("p", {
                          className: "font-semibold",
                          children: "Payment successful — you're all set.",
                        }),
                        (0, t.jsx)("p", {
                          className: "mt-0.5 text-success/90",
                          children:
                            "Your plan is active and your credits are ready. Head to the dashboard to start finding leads and building sites.",
                        }),
                      ],
                    }),
                  ],
                }),
              P &&
                (0, t.jsxs)("div", {
                  className:
                    "mb-6 flex items-start gap-3 rounded-xl border border-success/30 bg-success/10 p-4 text-sm text-success",
                  role: "status",
                  children: [
                    (0, t.jsx)(g.Sparkles, {
                      className: "mt-0.5 size-5 shrink-0",
                    }),
                    (0, t.jsxs)("div", {
                      children: [
                        (0, t.jsx)("p", {
                          className: "font-semibold",
                          children: "Credits added.",
                        }),
                        (0, t.jsx)("p", {
                          className: "mt-0.5 text-success/90",
                          children:
                            "Your top-up is on its way to your balance. If it isn't showing yet, refresh in a moment.",
                        }),
                      ],
                    }),
                  ],
                }),
              (0, t.jsxs)(f.Reveal, {
                children: [
                  (0, t.jsx)(l, { planSlug: D, planStatus: x.plan_status }),
                  (0, t.jsxs)("div", {
                    className: "mt-5 flex flex-wrap items-center gap-3",
                    children: [
                      (0, t.jsxs)(d.Button, {
                        size: "lg",
                        onClick: z,
                        disabled: w,
                        className: "px-4",
                        children: [
                          (0, t.jsx)(p.CreditCard, {}),
                          w ? "Opening…" : "Manage billing",
                        ],
                      }),
                      (0, t.jsxs)(d.Button, {
                        size: "lg",
                        variant: "outline",
                        onClick: () => O.push("/pricing"),
                        className: "px-4",
                        children: [(0, t.jsx)(g.Sparkles, {}), "Change plan"],
                      }),
                    ],
                  }),
                  (0, t.jsx)("p", {
                    className: "mt-3 text-xs text-muted-foreground",
                    children:
                      "Manage billing opens Stripe's secure page to cancel, update your card, or view invoices.",
                  }),
                  N &&
                    (0, t.jsx)("p", {
                      className: "mt-2 text-sm text-destructive",
                      children: N,
                    }),
                ],
              }),
              (0, t.jsx)(f.Reveal, {
                i: 1,
                children: (0, t.jsxs)(u.Card, {
                  className: "p-6 mb-6 space-y-5",
                  children: [
                    (0, t.jsx)("h3", {
                      className:
                        "text-sm font-semibold text-foreground uppercase tracking-wider",
                      children: "Monthly usage",
                    }),
                    (0, t.jsx)(a, {
                      used: B.credits - x.credits_remaining,
                      total: B.credits,
                      label: "Credits",
                    }),
                    (0, t.jsx)(a, {
                      used: x.leads_used_this_period,
                      total: B.leads,
                      label: "Leads",
                    }),
                    (0, t.jsx)(a, {
                      used: x.websites_created_this_period,
                      total: B.websites,
                      label: "Websites",
                    }),
                  ],
                }),
              }),
              (0, t.jsx)(f.Reveal, {
                i: 2,
                children: (0, t.jsxs)(u.Card, {
                  className: "p-6 mb-6",
                  children: [
                    (0, t.jsx)("h3", {
                      className:
                        "text-sm font-semibold text-foreground uppercase tracking-wider",
                      children: "Buy more credits",
                    }),
                    (0, t.jsx)("p", {
                      className: "mt-1 text-sm text-muted-foreground",
                      children:
                        "Out of credits before your plan renews? Top up instantly — these never expire.",
                    }),
                    (0, t.jsx)("div", {
                      className: "mt-4 grid gap-3 sm:grid-cols-2",
                      children: i.CREDIT_TOPUPS.map((e) =>
                        (0, t.jsxs)(
                          "div",
                          {
                            className:
                              "flex items-center justify-between rounded-xl border border-border p-4",
                            children: [
                              (0, t.jsxs)("div", {
                                children: [
                                  (0, t.jsx)("p", {
                                    className: "font-semibold text-foreground",
                                    children: i.TOPUPS[e].label,
                                  }),
                                  (0, t.jsxs)("p", {
                                    className:
                                      "text-sm text-muted-foreground tabular-nums",
                                    children: ["$", i.TOPUPS[e].price],
                                  }),
                                ],
                              }),
                              (0, t.jsx)(d.Button, {
                                variant: "outline",
                                onClick: () => U(e),
                                disabled: null !== E,
                                className: "px-4",
                                children: E === e ? "Opening…" : "Buy",
                              }),
                            ],
                          },
                          e,
                        ),
                      ),
                    }),
                    L &&
                      (0, t.jsx)("p", {
                        className: "mt-3 text-sm text-destructive",
                        children: L,
                      }),
                  ],
                }),
              }),
              (0, t.jsx)(f.Reveal, {
                i: 3,
                children: (0, t.jsxs)(u.Card, {
                  children: [
                    (0, t.jsx)("div", {
                      className: "px-6 py-4 border-b border-border",
                      children: (0, t.jsx)("h3", {
                        className:
                          "text-sm font-semibold text-foreground uppercase tracking-wider",
                        children: "Transaction history",
                      }),
                    }),
                    (0, t.jsx)(o, { transactions: x.transactions }),
                  ],
                }),
              }),
            ],
          });
        },
      ],
      730997,
    );
  },
]);
