(globalThis.TURBOPACK || (globalThis.TURBOPACK = [])).push([
  "object" == typeof document ? document.currentScript : void 0,
  818581,
  (e, t, r) => {
    "use strict";
    Object.defineProperty(r, "__esModule", { value: !0 }),
      Object.defineProperty(r, "useMergedRef", {
        enumerable: !0,
        get: function () {
          return o;
        },
      });
    let n = e.r(271645);
    function o(e, t) {
      let r = (0, n.useRef)(null),
        o = (0, n.useRef)(null);
      return (0, n.useCallback)(
        (n) => {
          if (null === n) {
            let e = r.current;
            e && ((r.current = null), e());
            let t = o.current;
            t && ((o.current = null), t());
          } else e && (r.current = a(e, n)), t && (o.current = a(t, n));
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
  284508,
  (e, t, r) => {
    "use strict";
    Object.defineProperty(r, "__esModule", { value: !0 }),
      Object.defineProperty(r, "errorOnce", {
        enumerable: !0,
        get: function () {
          return n;
        },
      });
    let n = (e) => {};
  },
  522016,
  (e, t, r) => {
    "use strict";
    Object.defineProperty(r, "__esModule", { value: !0 });
    var n = {
      default: function () {
        return b;
      },
      useLinkStatus: function () {
        return x;
      },
    };
    for (var o in n) Object.defineProperty(r, o, { enumerable: !0, get: n[o] });
    let a = e.r(190809),
      i = e.r(843476),
      l = a._(e.r(271645)),
      s = e.r(195057),
      u = e.r(8372),
      c = e.r(818581),
      d = e.r(718967),
      f = e.r(405550);
    e.r(233525);
    let p = e.r(388540),
      m = e.r(91949),
      g = e.r(573668),
      h = e.r(509396);
    function b(t) {
      var r, n;
      let o,
        a,
        b,
        [x, y] = (0, l.useOptimistic)(m.IDLE_LINK_STATUS),
        w = (0, l.useRef)(null),
        {
          href: j,
          as: N,
          children: k,
          prefetch: C = null,
          passHref: E,
          replace: S,
          shallow: P,
          scroll: T,
          onClick: _,
          onMouseEnter: O,
          onTouchStart: R,
          legacyBehavior: D = !1,
          onNavigate: A,
          transitionTypes: L,
          ref: z,
          unstable_dynamicOnHover: I,
          ...B
        } = t;
      (o = k),
        D &&
          ("string" == typeof o || "number" == typeof o) &&
          (o = (0, i.jsx)("a", { children: o }));
      let M = l.default.useContext(u.AppRouterContext),
        U = !1 !== C,
        H =
          !1 !== C
            ? null === (n = C) || "auto" === n
              ? h.FetchStrategy.PPR
              : h.FetchStrategy.Full
            : h.FetchStrategy.PPR,
        $ = "string" == typeof (r = N || j) ? r : (0, s.formatUrl)(r);
      if (D) {
        if (o?.$$typeof === Symbol.for("react.lazy"))
          throw Object.defineProperty(
            Error(
              "`<Link legacyBehavior>` received a direct child that is either a Server Component, or JSX that was loaded with React.lazy(). This is not supported. Either remove legacyBehavior, or make the direct child a Client Component that renders the Link's `<a>` tag.",
            ),
            "__NEXT_ERROR_CODE",
            { value: "E863", enumerable: !1, configurable: !0 },
          );
        a = l.default.Children.only(o);
      }
      let F = D ? a && "object" == typeof a && a.ref : z,
        K = l.default.useCallback(
          (e) => (
            null !== M &&
              (w.current = (0, m.mountLinkInstance)(e, $, M, H, U, y)),
            () => {
              w.current &&
                ((0, m.unmountLinkForCurrentNavigation)(w.current),
                (w.current = null)),
                (0, m.unmountPrefetchableInstance)(e);
            }
          ),
          [U, $, M, H, y],
        ),
        W = {
          ref: (0, c.useMergedRef)(K, F),
          onClick(t) {
            D || "function" != typeof _ || _(t),
              D &&
                a.props &&
                "function" == typeof a.props.onClick &&
                a.props.onClick(t),
              !M ||
                t.defaultPrevented ||
                (function (t, r, n, o, a, i, s) {
                  if ("u" > typeof window) {
                    let u,
                      { nodeName: c } = t.currentTarget;
                    if (
                      ("A" === c.toUpperCase() &&
                        (((u = t.currentTarget.getAttribute("target")) &&
                          "_self" !== u) ||
                          t.metaKey ||
                          t.ctrlKey ||
                          t.shiftKey ||
                          t.altKey ||
                          (t.nativeEvent && 2 === t.nativeEvent.which))) ||
                      t.currentTarget.hasAttribute("download")
                    )
                      return;
                    if (!(0, g.isLocalURL)(r)) {
                      o && (t.preventDefault(), location.replace(r));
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
                    let { dispatchNavigateAction: d } = e.r(699781);
                    l.default.startTransition(() => {
                      d(
                        r,
                        o ? "replace" : "push",
                        !1 === a
                          ? p.ScrollBehavior.NoScroll
                          : p.ScrollBehavior.Default,
                        n.current,
                        s,
                      );
                    });
                  }
                })(t, $, w, S, T, A, L);
          },
          onMouseEnter(e) {
            D || "function" != typeof O || O(e),
              D &&
                a.props &&
                "function" == typeof a.props.onMouseEnter &&
                a.props.onMouseEnter(e),
              M && U && (0, m.onNavigationIntent)(e.currentTarget, !0 === I);
          },
          onTouchStart: function (e) {
            D || "function" != typeof R || R(e),
              D &&
                a.props &&
                "function" == typeof a.props.onTouchStart &&
                a.props.onTouchStart(e),
              M && U && (0, m.onNavigationIntent)(e.currentTarget, !0 === I);
          },
        };
      return (
        (0, d.isAbsoluteUrl)($)
          ? (W.href = $)
          : (D && !E && ("a" !== a.type || "href" in a.props)) ||
            (W.href = (0, f.addBasePath)($)),
        (b = D
          ? l.default.cloneElement(a, W)
          : (0, i.jsx)("a", { ...B, ...W, children: o })),
        (0, i.jsx)(v.Provider, { value: x, children: b })
      );
    }
    e.r(284508);
    let v = (0, l.createContext)(m.IDLE_LINK_STATUS),
      x = () => (0, l.useContext)(v);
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
  630628,
  (e) => {
    "use strict";
    var t = e.i(271645);
    let r = {};
    e.s([
      "useRefWithInit",
      0,
      function (e, n) {
        let o = t.useRef(r);
        return o.current === r && (o.current = e(n)), o;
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
      return i(e)
        ? { ...l(e, r) }
        : (function (e) {
            let t = { ...e };
            for (let e in t) {
              let r = t[e];
              a(e, r) && (t[e] = s(r));
            }
            return t;
          })(e);
    }
    function o(e, r) {
      return i(r)
        ? l(r, e)
        : (function (e, r) {
            if (!r) return e;
            for (let n in r) {
              let o = r[n];
              switch (n) {
                case "style":
                  e[n] = t(e.style, o);
                  break;
                case "className":
                  e[n] = c(e.className, o);
                  break;
                default:
                  a(n, o)
                    ? (e[n] = (function (e, t) {
                        return t
                          ? e
                            ? (...r) => {
                                let n = r[0];
                                if (d(n)) {
                                  u(n);
                                  let o = t(...r);
                                  return (
                                    n.baseUIHandlerPrevented || e?.(...r), o
                                  );
                                }
                                let o = t(...r);
                                return e?.(...r), o;
                              }
                            : s(t)
                          : e;
                      })(e[n], o))
                    : (e[n] = o);
              }
            }
            return e;
          })(e, r);
    }
    function a(e, t) {
      let r = e.charCodeAt(0),
        n = e.charCodeAt(1),
        o = e.charCodeAt(2);
      return (
        111 === r &&
        110 === n &&
        o >= 65 &&
        o <= 90 &&
        ("function" == typeof t || void 0 === t)
      );
    }
    function i(e) {
      return "function" == typeof e;
    }
    function l(e, t) {
      return i(e) ? e(t) : (e ?? r);
    }
    function s(e) {
      return e
        ? (...t) => {
            let r = t[0];
            return d(r) && u(r), e(...t);
          }
        : e;
    }
    function u(e) {
      return (
        (e.preventBaseUIHandler = () => {
          e.baseUIHandlerPrevented = !0;
        }),
        e
      );
    }
    function c(e, t) {
      return t ? (e ? t + " " + e : t) : e;
    }
    function d(e) {
      return null != e && "object" == typeof e && "nativeEvent" in e;
    }
    e.s(
      [
        "makeEventPreventable",
        0,
        u,
        "mergeClassNames",
        0,
        c,
        "mergeProps",
        0,
        function (e, t, r, a, i) {
          if (!r && !a && !i && !e) return n(t);
          let l = n(e);
          return (
            t && (l = o(l, t)),
            r && (l = o(l, r)),
            a && (l = o(l, a)),
            i && (l = o(l, i)),
            l
          );
        },
        "mergePropsN",
        0,
        function (e) {
          if (0 === e.length) return r;
          if (1 === e.length) return n(e[0]);
          let t = n(e[0]);
          for (let r = 1; r < e.length; r += 1) t = o(t, e[r]);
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
    function o(e, t, r, o) {
      var l, s, u, c, d;
      let f = (0, n.useRefWithInit)(a).current;
      return (
        (l = f),
        (s = e),
        (u = t),
        (c = r),
        (d = o),
        (l.refs[0] !== s ||
          l.refs[1] !== u ||
          l.refs[2] !== c ||
          l.refs[3] !== d) &&
          i(f, [e, t, r, o]),
        f.callback
      );
    }
    function a() {
      return { callback: null, cleanup: null, refs: [] };
    }
    function i(e, t) {
      if (((e.refs = t), t.every((e) => null == e))) {
        e.callback = null;
        return;
      }
      e.callback = (r) => {
        if ((e.cleanup && (e.cleanup(), (e.cleanup = null)), null != r)) {
          let n = Array(t.length).fill(null);
          for (let e = 0; e < t.length; e += 1) {
            let o = t[e];
            if (null != o)
              switch (typeof o) {
                case "function": {
                  let t = o(r);
                  "function" == typeof t && (n[e] = t);
                  break;
                }
                case "object":
                  o.current = r;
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
    function s(e) {
      return l >= e;
    }
    function u(e) {
      if (!r.isValidElement(e)) return null;
      let t = e.props;
      return (s(19) ? t?.ref : e.ref) ?? null;
    }
    e.s(["isReactVersionAtLeast", 0, s], 35423);
    var c = e.i(222522);
    Object.freeze([]);
    let d = Object.freeze({});
    e.s(["EMPTY_OBJECT", 0, d, "NOOP", 0, function () {}], 417514);
    var f = e.i(119805);
    let p = Symbol.for("react.lazy");
    e.s(
      [
        "useRenderElement",
        0,
        function (e, l, s = {}) {
          let m = l.render,
            g = (function (e, t = {}) {
              var r, l, s, p;
              let { className: m, style: g, render: h } = e,
                {
                  state: b = d,
                  ref: v,
                  props: x,
                  stateAttributesMapping: y,
                  enabled: w = !0,
                } = t,
                j = w ? ("function" == typeof m ? m(b) : m) : void 0,
                N = w ? ("function" == typeof g ? g(b) : g) : void 0,
                k = w
                  ? (function (e, t) {
                      let r = {};
                      for (let n in e) {
                        let o = e[n];
                        if (t?.hasOwnProperty(n)) {
                          let e = t[n](o);
                          null != e && Object.assign(r, e);
                          continue;
                        }
                        !0 === o
                          ? (r[`data-${n.toLowerCase()}`] = "")
                          : o && (r[`data-${n.toLowerCase()}`] = o.toString());
                      }
                      return r;
                    })(b, y)
                  : d,
                C =
                  w && x
                    ? Array.isArray((l = x))
                      ? (0, f.mergePropsN)(l)
                      : (0, f.mergeProps)(void 0, l)
                    : void 0,
                E = w ? ((0, c.mergeObjects)(k, C) ?? {}) : d;
              if ("u" > typeof document)
                if (w)
                  if (Array.isArray(v)) {
                    let e;
                    (r = [E.ref, u(h), ...v]),
                      (s = e = (0, n.useRefWithInit)(a).current),
                      (p = r),
                      (s.refs.length !== p.length ||
                        s.refs.some((e, t) => e !== p[t])) &&
                        i(e, r),
                      (E.ref = e.callback);
                  } else E.ref = o(E.ref, u(h), v);
                else o(null, null);
              return w
                ? (void 0 !== j &&
                    (E.className = (0, f.mergeClassNames)(E.className, j)),
                  void 0 !== N && (E.style = (0, c.mergeObjects)(E.style, N)),
                  E)
                : d;
            })(l, s);
          return !1 === s.enabled
            ? null
            : (function (e, n, o, a) {
                if (n) {
                  if ("function" == typeof n) return n(o, a);
                  let e = (0, f.mergeProps)(o, n.props);
                  e.ref = o.ref;
                  let t = n;
                  return (
                    t?.$$typeof === p && (t = r.Children.toArray(n)[0]),
                    r.cloneElement(t, e)
                  );
                }
                if (e && "string" == typeof e) {
                  var i, l;
                  return (
                    (i = e),
                    (l = o),
                    "button" === i
                      ? (0, r.createElement)("button", {
                          type: "button",
                          ...l,
                          key: l.key,
                        })
                      : "img" === i
                        ? (0, r.createElement)("img", {
                            alt: "",
                            ...l,
                            key: l.key,
                          })
                        : r.createElement(i, l)
                  );
                }
                throw Error((0, t.default)(8));
              })(e, m, g, s.state ?? d);
        },
      ],
      269095,
    );
    var m = e.i(207670);
    let g = (e) => ("boolean" == typeof e ? `${e}` : 0 === e ? "0" : e),
      h = m.clsx;
    e.s(
      [
        "cva",
        0,
        (e, t) => (r) => {
          var n;
          if ((null == t ? void 0 : t.variants) == null)
            return h(
              e,
              null == r ? void 0 : r.class,
              null == r ? void 0 : r.className,
            );
          let { variants: o, defaultVariants: a } = t,
            i = Object.keys(o).map((e) => {
              let t = null == r ? void 0 : r[e],
                n = null == a ? void 0 : a[e];
              if (null === t) return null;
              let i = g(t) || g(n);
              return o[e][i];
            }),
            l =
              r &&
              Object.entries(r).reduce((e, t) => {
                let [r, n] = t;
                return void 0 === n || (e[r] = n), e;
              }, {});
          return h(
            e,
            i,
            null == t || null == (n = t.compoundVariants)
              ? void 0
              : n.reduce((e, t) => {
                  let { class: r, className: n, ...o } = t;
                  return Object.entries(o).every((e) => {
                    let [t, r] = e;
                    return Array.isArray(r)
                      ? r.includes({ ...a, ...l }[t])
                      : { ...a, ...l }[t] === r;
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
    function o() {
      return "u" > typeof window;
    }
    function a(e) {
      return s(e) ? (e.nodeName || "").toLowerCase() : "#document";
    }
    function i(e) {
      var t;
      return (
        (null == e || null == (t = e.ownerDocument) ? void 0 : t.defaultView) ||
        window
      );
    }
    function l(e) {
      var t;
      return null ==
        (t = (s(e) ? e.ownerDocument : e.document) || window.document)
        ? void 0
        : t.documentElement;
    }
    function s(e) {
      return !!o() && (e instanceof Node || e instanceof i(e).Node);
    }
    function u(e) {
      return !!o() && (e instanceof Element || e instanceof i(e).Element);
    }
    function c(e) {
      return (
        !!o() && (e instanceof HTMLElement || e instanceof i(e).HTMLElement)
      );
    }
    function d(e) {
      return (
        !(!o() || "u" < typeof ShadowRoot) &&
        (e instanceof ShadowRoot || e instanceof i(e).ShadowRoot)
      );
    }
    function f(e) {
      let { overflow: t, overflowX: r, overflowY: n, display: o } = y(e);
      return (
        /auto|scroll|overlay|hidden|clip/.test(t + n + r) &&
        "inline" !== o &&
        "contents" !== o
      );
    }
    function p(e) {
      try {
        if (e.matches(":popover-open")) return !0;
      } catch (e) {}
      try {
        return e.matches(":modal");
      } catch (e) {
        return !1;
      }
    }
    let m = /transform|translate|scale|rotate|perspective|filter/,
      g = /paint|layout|strict|content/,
      h = (e) => !!e && "none" !== e;
    function b(e) {
      let t = u(e) ? y(e) : e;
      return (
        h(t.transform) ||
        h(t.translate) ||
        h(t.scale) ||
        h(t.rotate) ||
        h(t.perspective) ||
        (!v() && (h(t.backdropFilter) || h(t.filter))) ||
        m.test(t.willChange || "") ||
        g.test(t.contain || "")
      );
    }
    function v() {
      return (
        null == t &&
          (t =
            "u" > typeof CSS &&
            CSS.supports &&
            CSS.supports("-webkit-backdrop-filter", "none")),
        t
      );
    }
    function x(e) {
      return /^(html|body|#document)$/.test(a(e));
    }
    function y(e) {
      return i(e).getComputedStyle(e);
    }
    function w(e) {
      if ("html" === a(e)) return e;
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
          for (; c(t) && !x(t); ) {
            if (b(t)) return t;
            if (p(t)) break;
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
        a,
        "getNodeScroll",
        0,
        function (e) {
          return u(e)
            ? { scrollLeft: e.scrollLeft, scrollTop: e.scrollTop }
            : { scrollLeft: e.scrollX, scrollTop: e.scrollY };
        },
        "getOverflowAncestors",
        0,
        function e(t, r, n) {
          var o;
          void 0 === r && (r = []), void 0 === n && (n = !0);
          let a = (function e(t) {
              let r = w(t);
              return x(r)
                ? t.ownerDocument
                  ? t.ownerDocument.body
                  : t.body
                : c(r) && f(r)
                  ? r
                  : e(r);
            })(t),
            l = a === (null == (o = t.ownerDocument) ? void 0 : o.body),
            s = i(a);
          if (!l) return r.concat(a, e(a, [], n));
          {
            let t = j(s);
            return r.concat(
              s,
              s.visualViewport || [],
              f(a) ? a : [],
              t && n ? e(t) : [],
            );
          }
        },
        "getParentNode",
        0,
        w,
        "getWindow",
        0,
        i,
        "isContainingBlock",
        0,
        b,
        "isElement",
        0,
        u,
        "isHTMLElement",
        0,
        c,
        "isLastTraversableNode",
        0,
        x,
        "isNode",
        0,
        s,
        "isOverflowElement",
        0,
        f,
        "isShadowRoot",
        0,
        d,
        "isTableElement",
        0,
        function (e) {
          return /^(table|td|th)$/.test(a(e));
        },
        "isTopLayer",
        0,
        p,
        "isWebKit",
        0,
        v,
      ],
      229315,
    );
    let N = { ...n };
    e.s(["SafeReact", 0, N], 493733);
    var k = e.i(630628);
    let C = N.useInsertionEffect,
      E = C && C !== N.useLayoutEffect ? C : (e) => e();
    function S(e) {
      let t = (0, k.useRefWithInit)(P).current;
      return (t.next = e), E(t.effect), t.trampoline;
    }
    function P() {
      let e = {
        next: void 0,
        callback: T,
        trampoline: (...t) => e.callback?.(...t),
        effect: () => {
          e.callback = e.next;
        },
      };
      return e;
    }
    function T() {}
    e.s(["useStableCallback", 0, S], 676477);
    let _ = "u" > typeof document ? n.useLayoutEffect : () => {};
    e.s(["useIsoLayoutEffect", 0, _], 500977);
    var O = e.i(119805),
      R = e.i(367805);
    let D = n.createContext(void 0);
    function A(e) {
      return c(e) && "BUTTON" === e.tagName;
    }
    var L = e.i(269095);
    let z = n.forwardRef(function (e, t) {
      let {
          render: r,
          className: o,
          disabled: a = !1,
          focusableWhenDisabled: i = !1,
          nativeButton: l = !0,
          style: s,
          ...u
        } = e,
        { getButtonProps: c, buttonRef: d } = (function (e = {}) {
          let {
              disabled: t = !1,
              focusableWhenDisabled: r,
              tabIndex: o = 0,
              native: a = !0,
              composite: i,
            } = e,
            l = n.useRef(null),
            s = (function (e = !1) {
              let t = n.useContext(D);
              if (void 0 === t && !e) throw Error((0, R.default)(16));
              return t;
            })(!0),
            u = i ?? void 0 !== s,
            { props: c } = (function (e) {
              let {
                  focusableWhenDisabled: t,
                  disabled: r,
                  composite: o = !1,
                  tabIndex: a = 0,
                  isNativeButton: i,
                } = e,
                l = o && !1 !== t,
                s = o && !1 === t;
              return {
                props: n.useMemo(() => {
                  let e = {
                    onKeyDown(e) {
                      r && t && "Tab" !== e.key && e.preventDefault();
                    },
                  };
                  return (
                    o ||
                      ((e.tabIndex = a), !i && r && (e.tabIndex = t ? a : -1)),
                    ((i && (t || l)) || (!i && r)) && (e["aria-disabled"] = r),
                    i && (!t || s) && (e.disabled = r),
                    e
                  );
                }, [o, r, t, l, s, i, a]),
              };
            })({
              focusableWhenDisabled: r,
              disabled: t,
              composite: u,
              tabIndex: o,
              isNativeButton: a,
            }),
            d = n.useCallback(() => {
              let e = l.current;
              A(e) &&
                u &&
                t &&
                void 0 === c.disabled &&
                e.disabled &&
                (e.disabled = !1);
            }, [t, c.disabled, u]);
          return (
            _(d, [d]),
            {
              getButtonProps: n.useCallback(
                (e = {}) => {
                  let {
                    onClick: r,
                    onMouseDown: n,
                    onKeyUp: o,
                    onKeyDown: i,
                    onPointerDown: l,
                    ...s
                  } = e;
                  return (0, O.mergeProps)(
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
                          ((0, O.makeEventPreventable)(e),
                          i?.(e),
                          e.baseUIHandlerPrevented)
                        )
                          return;
                        let o = e.target === e.currentTarget,
                          l = e.currentTarget,
                          s = A(l),
                          c =
                            !a && ((n = l), !!(n?.tagName === "A" && n?.href)),
                          d = o && (a ? s : !c),
                          f = "Enter" === e.key,
                          p = " " === e.key,
                          m = l.getAttribute("role"),
                          g =
                            m?.startsWith("menuitem") ||
                            "option" === m ||
                            "gridcell" === m;
                        if (o && u && p) {
                          if (e.defaultPrevented && g) return;
                          e.preventDefault(),
                            c || (a && s)
                              ? (l.click(), e.preventBaseUIHandler())
                              : d && (r?.(e), e.preventBaseUIHandler());
                          return;
                        }
                        d &&
                          (!a && (p || f) && e.preventDefault(),
                          !a && f && r?.(e));
                      },
                      onKeyUp(e) {
                        t ||
                          (((0, O.makeEventPreventable)(e),
                          o?.(e),
                          e.target === e.currentTarget &&
                            a &&
                            u &&
                            A(e.currentTarget) &&
                            " " === e.key)
                            ? e.preventDefault()
                            : !e.baseUIHandlerPrevented &&
                              (e.target !== e.currentTarget ||
                                a ||
                                u ||
                                " " !== e.key ||
                                r?.(e)));
                      },
                      onPointerDown(e) {
                        t ? e.preventDefault() : l?.(e);
                      },
                    },
                    a ? { type: "button" } : { role: "button" },
                    c,
                    s,
                  );
                },
                [t, c, u, a],
              ),
              buttonRef: S((e) => {
                (l.current = e), d();
              }),
            }
          );
        })({ disabled: a, focusableWhenDisabled: i, native: l });
      return (0, L.useRenderElement)("button", e, {
        state: { disabled: a },
        ref: [t, d],
        props: [u, c],
      });
    });
    var I = e.i(225913),
      B = e.i(975157);
    let M = (0, I.cva)(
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
          ...o
        }) {
          return (0, r.jsx)(z, {
            "data-slot": "button",
            className: (0, B.cn)(M({ variant: t, size: n, className: e })),
            ...o,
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
      function (e, o, a) {
        var i, l;
        if (!t()) {
          let e =
            "[Vercel Web Analytics] Please import `track` from `@vercel/analytics/server` when using this function in a server environment";
          if (n()) console.warn(e);
          else throw Error(e);
          return;
        }
        if (!o) {
          null == (i = window.va) ||
            i.call(window, "event", { name: e, options: a });
          return;
        }
        try {
          let t = (function (e, t) {
            if (!e) return;
            let r = e,
              n = [];
            for (let [o, a] of Object.entries(e))
              "object" == typeof a &&
                null !== a &&
                (t.strip
                  ? (r = (function (e, { [e]: t, ...r }) {
                      return r;
                    })(o, r))
                  : n.push(o));
            if (n.length > 0 && !t.strip)
              throw Error(
                `The following properties are not valid: ${n.join(", ")}. Only strings, numbers, booleans, and null are allowed.`,
              );
            return r;
          })(o, { strip: n() });
          null == (l = window.va) ||
            l.call(window, "event", { name: e, data: t, options: a });
        } catch (e) {
          e instanceof Error && "development" === r() && console.error(e);
        }
      },
    ]);
  },
  400388,
  (e) => {
    "use strict";
    var t = e.i(843476),
      r = e.i(271645),
      n = e.i(333815),
      o = e.i(618566),
      a = e.i(522016),
      i = e.i(519455),
      l = e.i(621724),
      s = e.i(15174);
    let u =
      "w-full rounded-xl border border-input bg-background px-3.5 py-3 text-base text-foreground placeholder:text-muted-foreground transition-colors focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/30";
    e.s([
      "default",
      0,
      function () {
        let [e, c] = (0, r.useState)(""),
          [d, f] = (0, r.useState)(""),
          [p, m] = (0, r.useState)(!1),
          [g, h] = (0, r.useState)(null),
          [b, v] = (0, r.useState)(!1),
          [x, y] = (0, r.useState)(!1),
          [w, j] = (0, r.useState)(!1),
          [N, k] = (0, r.useState)("signin"),
          [C, E] = (0, r.useState)(""),
          [S, P] = (0, r.useState)(""),
          T = (0, o.useRouter)(),
          _ = (0, r.useRef)(null),
          O = _.current ?? (_.current = (0, n.createClient)());
        (0, r.useEffect)(() => {
          let e = (e) =>
              new URLSearchParams(e.startsWith("#") ? e.slice(1) : e),
            t = e(window.location.search),
            r = e(window.location.hash),
            n = t.get("error_code") || r.get("error_code"),
            o = t.get("error") || r.get("error");
          ("otp_expired" === n || "access_denied" === o) && y(!0),
            (window.location.hash ||
              /[?&]error/.test(window.location.search)) &&
              window.history.replaceState(
                {},
                document.title,
                window.location.pathname,
              );
        }, []);
        let R = async (e) => {
            T.push(s.HOME_PATH);
          },
          D = async () => {
            if (!e) return void h("Enter your email above first, then resend.");
            m(!0), h(null);
            let { error: t } = await O.auth.resend({
              type: "signup",
              email: e,
              options: {
                emailRedirectTo: `${window.location.origin}/auth/callback`,
              },
            });
            m(!1), t ? h(t.message) : (j(!0), y(!1));
          },
          A = async (t) => {
            t.preventDefault(), m(!0), h(null);
            let { data: r, error: n } = await O.auth.signInWithPassword({
              email: e,
              password: d,
            });
            if (n) {
              h(n.message), m(!1);
              return;
            }
            (0, l.track)("login", { method: "password" }),
              await R(r.user.id),
              m(!1);
          },
          L = async () => {
            m(!0),
              await O.auth.signInWithOAuth({
                provider: "google",
                options: {
                  redirectTo: `${window.location.origin}/auth/callback`,
                },
              }),
              m(!1);
          },
          z = async (t) => {
            if ((t.preventDefault(), !e))
              return void h("Enter your email first.");
            m(!0), h(null);
            let { error: r } = await O.auth.resetPasswordForEmail(e);
            m(!1), r ? h(r.message) : (j(!1), k("reset-code"));
          },
          I = async (t) => {
            t.preventDefault(), m(!0), h(null);
            let r = C.replace(/\D/g, ""),
              { error: n } = await O.auth.verifyOtp({
                email: e,
                token: r,
                type: "recovery",
              });
            if (n) {
              h(n.message), m(!1);
              return;
            }
            let { error: o } = await O.auth.updateUser({ password: S });
            if (o) {
              h(o.message), m(!1);
              return;
            }
            (0, l.track)("login", { method: "password_reset" });
            let {
              data: { user: a },
            } = await O.auth.getUser();
            a && (await R(a.id)), m(!1);
          },
          B = async () => {
            h(null);
            let { error: t } = await O.auth.resetPasswordForEmail(e);
            t ? h(t.message) : j(!0);
          },
          M =
            "signin" === N
              ? { title: "Welcome back", sub: "Sign in to your account" }
              : {
                  title: "Reset your password",
                  sub:
                    "reset-request" === N
                      ? "We'll email you a code"
                      : "Enter the code and a new password",
                };
        return (0, t.jsx)("div", {
          className:
            "flex min-h-screen items-center justify-center bg-background px-4",
          children: (0, t.jsxs)("div", {
            className: "w-full max-w-sm",
            children: [
              (0, t.jsxs)("div", {
                className: "mb-8 text-center",
                children: [
                  (0, t.jsx)(a.default, {
                    href: "/",
                    className:
                      "mb-6 inline-flex min-h-[44px] items-center gap-2",
                    children: (0, t.jsx)("div", {
                      className:
                        "flex size-9 items-center justify-center rounded-xl bg-primary shadow-lg shadow-primary/25",
                      children: (0, t.jsx)("span", {
                        className: "text-sm font-bold text-primary-foreground",
                        children: "P",
                      }),
                    }),
                  }),
                  (0, t.jsx)("h1", {
                    className: "text-2xl font-bold text-foreground",
                    children: M.title,
                  }),
                  (0, t.jsx)("p", {
                    className: "mt-1.5 text-base text-muted-foreground",
                    children: M.sub,
                  }),
                ],
              }),
              "signin" === N &&
                x &&
                (0, t.jsxs)("div", {
                  className:
                    "mb-4 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-warning",
                  children: [
                    (0, t.jsx)("p", {
                      className: "font-semibold",
                      children: "Your email link expired or was already used.",
                    }),
                    (0, t.jsx)("p", {
                      className: "mt-1 text-warning/90",
                      children:
                        "Enter your email below, then tap “Resend confirmation” to get a fresh one.",
                    }),
                  ],
                }),
              "signin" === N &&
                w &&
                (0, t.jsxs)("div", {
                  className:
                    "mb-4 rounded-xl border border-success/30 bg-success/10 p-4 text-sm text-success",
                  children: [
                    (0, t.jsx)("p", {
                      className: "font-semibold",
                      children: "New confirmation email sent.",
                    }),
                    (0, t.jsx)("p", {
                      className: "mt-1 text-success/90",
                      children:
                        "Check your inbox (and spam), then finish signing up.",
                    }),
                  ],
                }),
              (0, t.jsxs)("div", {
                className:
                  "rounded-2xl border border-border bg-card p-6 shadow-sm",
                children: [
                  "signin" === N &&
                    (0, t.jsxs)(t.Fragment, {
                      children: [
                        (0, t.jsxs)("form", {
                          onSubmit: A,
                          className: "space-y-4",
                          children: [
                            (0, t.jsxs)("div", {
                              children: [
                                (0, t.jsx)("label", {
                                  className:
                                    "mb-1.5 block text-xs font-medium text-muted-foreground",
                                  children: "Email",
                                }),
                                (0, t.jsx)("input", {
                                  type: "email",
                                  value: e,
                                  onChange: (e) => c(e.target.value),
                                  required: !0,
                                  placeholder: "you@example.com",
                                  className: u,
                                }),
                              ],
                            }),
                            (0, t.jsxs)("div", {
                              children: [
                                (0, t.jsx)("label", {
                                  className:
                                    "mb-1.5 block text-xs font-medium text-muted-foreground",
                                  children: "Password",
                                }),
                                (0, t.jsxs)("div", {
                                  className: "relative",
                                  children: [
                                    (0, t.jsx)("input", {
                                      type: b ? "text" : "password",
                                      value: d,
                                      onChange: (e) => f(e.target.value),
                                      required: !0,
                                      placeholder: "••••••••",
                                      className: `${u} pr-12`,
                                    }),
                                    (0, t.jsx)("button", {
                                      type: "button",
                                      onClick: () => v(!b),
                                      className:
                                        "absolute right-1 top-1/2 flex min-h-[44px] -translate-y-1/2 items-center px-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
                                      children: b ? "Hide" : "Show",
                                    }),
                                  ],
                                }),
                              ],
                            }),
                            g &&
                              (0, t.jsx)("p", {
                                className:
                                  "rounded-lg bg-destructive/10 p-3 text-xs text-destructive",
                                children: g,
                              }),
                            (0, t.jsxs)("div", {
                              className:
                                "flex items-center justify-between pt-1",
                              children: [
                                (0, t.jsx)(i.Button, {
                                  type: "submit",
                                  disabled: p,
                                  className: "min-h-[44px] px-5 text-base",
                                  children: p ? "Signing in…" : "Sign in",
                                }),
                                (0, t.jsx)("button", {
                                  type: "button",
                                  onClick: () => {
                                    k("reset-request"), h(null), j(!1);
                                  },
                                  className:
                                    "inline-flex min-h-[44px] items-center text-base font-medium text-muted-foreground transition-colors hover:text-foreground",
                                  children: "Forgot password?",
                                }),
                              ],
                            }),
                          ],
                        }),
                        x &&
                          (0, t.jsx)(i.Button, {
                            type: "button",
                            variant: "secondary",
                            className: "mt-3 min-h-[44px] w-full text-base",
                            onClick: D,
                            disabled: p,
                            children: p
                              ? "Sending…"
                              : "Resend confirmation email",
                          }),
                        (0, t.jsxs)("div", {
                          className: "relative my-5",
                          children: [
                            (0, t.jsx)("div", {
                              className: "absolute inset-0 flex items-center",
                              children: (0, t.jsx)("div", {
                                className: "w-full border-t border-border",
                              }),
                            }),
                            (0, t.jsx)("div", {
                              className: "relative flex justify-center",
                              children: (0, t.jsx)("span", {
                                className:
                                  "bg-card px-3 text-xs text-muted-foreground",
                                children: "or",
                              }),
                            }),
                          ],
                        }),
                        (0, t.jsxs)(i.Button, {
                          variant: "outline",
                          size: "lg",
                          className: "min-h-[44px] w-full text-base",
                          onClick: L,
                          disabled: p,
                          children: [
                            (0, t.jsxs)("svg", {
                              className: "size-5",
                              viewBox: "0 0 24 24",
                              children: [
                                (0, t.jsx)("path", {
                                  fill: "#4285F4",
                                  d: "M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z",
                                }),
                                (0, t.jsx)("path", {
                                  fill: "#34A853",
                                  d: "M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z",
                                }),
                                (0, t.jsx)("path", {
                                  fill: "#FBBC05",
                                  d: "M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z",
                                }),
                                (0, t.jsx)("path", {
                                  fill: "#EA4335",
                                  d: "M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z",
                                }),
                              ],
                            }),
                            "Continue with Google",
                          ],
                        }),
                      ],
                    }),
                  "reset-request" === N &&
                    (0, t.jsxs)("form", {
                      onSubmit: z,
                      className: "space-y-4",
                      children: [
                        (0, t.jsxs)("div", {
                          children: [
                            (0, t.jsx)("label", {
                              className:
                                "mb-1.5 block text-xs font-medium text-muted-foreground",
                              children: "Email",
                            }),
                            (0, t.jsx)("input", {
                              type: "email",
                              value: e,
                              onChange: (e) => c(e.target.value),
                              required: !0,
                              placeholder: "you@example.com",
                              className: u,
                              autoFocus: !0,
                            }),
                          ],
                        }),
                        g &&
                          (0, t.jsx)("p", {
                            className:
                              "rounded-lg bg-destructive/10 p-3 text-xs text-destructive",
                            children: g,
                          }),
                        (0, t.jsx)(i.Button, {
                          type: "submit",
                          size: "lg",
                          className: "min-h-[44px] w-full text-base",
                          disabled: p,
                          children: p ? "Sending…" : "Send reset code",
                        }),
                        (0, t.jsx)("button", {
                          type: "button",
                          onClick: () => {
                            k("signin"), h(null);
                          },
                          className:
                            "block w-full min-h-[44px] text-center text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
                          children: "Back to sign in",
                        }),
                      ],
                    }),
                  "reset-code" === N &&
                    (0, t.jsxs)("form", {
                      onSubmit: I,
                      className: "space-y-4",
                      children: [
                        (0, t.jsxs)("p", {
                          className:
                            "text-center text-sm text-muted-foreground",
                          children: [
                            "We emailed a code to ",
                            (0, t.jsx)("strong", {
                              className: "text-foreground",
                              children: e,
                            }),
                            ".",
                          ],
                        }),
                        (0, t.jsxs)("div", {
                          children: [
                            (0, t.jsx)("label", {
                              className:
                                "mb-1.5 block text-xs font-medium text-muted-foreground",
                              children: "Reset code",
                            }),
                            (0, t.jsx)("input", {
                              inputMode: "numeric",
                              autoComplete: "one-time-code",
                              maxLength: 8,
                              value: C,
                              onChange: (e) =>
                                E(
                                  e.target.value.replace(/\D/g, "").slice(0, 8),
                                ),
                              placeholder: "Enter your code",
                              "aria-label": "Reset code",
                              autoFocus: !0,
                              className: `${u} text-center text-2xl font-semibold tracking-[0.3em]`,
                            }),
                          ],
                        }),
                        (0, t.jsxs)("div", {
                          children: [
                            (0, t.jsx)("label", {
                              className:
                                "mb-1.5 block text-xs font-medium text-muted-foreground",
                              children: "New password",
                            }),
                            (0, t.jsxs)("div", {
                              className: "relative",
                              children: [
                                (0, t.jsx)("input", {
                                  type: b ? "text" : "password",
                                  value: S,
                                  onChange: (e) => P(e.target.value),
                                  required: !0,
                                  minLength: 6,
                                  placeholder: "At least 6 characters",
                                  className: `${u} pr-12`,
                                }),
                                (0, t.jsx)("button", {
                                  type: "button",
                                  onClick: () => v(!b),
                                  className:
                                    "absolute right-1 top-1/2 flex min-h-[44px] -translate-y-1/2 items-center px-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
                                  children: b ? "Hide" : "Show",
                                }),
                              ],
                            }),
                          ],
                        }),
                        g &&
                          (0, t.jsx)("p", {
                            className:
                              "rounded-lg bg-destructive/10 p-3 text-xs text-destructive",
                            children: g,
                          }),
                        w &&
                          (0, t.jsx)("p", {
                            className:
                              "rounded-lg bg-success/10 p-3 text-xs text-success",
                            children: "New code sent. Check your inbox.",
                          }),
                        (0, t.jsx)(i.Button, {
                          type: "submit",
                          size: "lg",
                          className: "min-h-[44px] w-full text-base",
                          disabled: p || C.length < 6 || S.length < 6,
                          children: p
                            ? "Updating…"
                            : "Update password and sign in",
                        }),
                        (0, t.jsxs)("div", {
                          className:
                            "flex items-center justify-between text-sm",
                          children: [
                            (0, t.jsx)("button", {
                              type: "button",
                              onClick: () => {
                                k("signin"), h(null), E(""), P(""), j(!1);
                              },
                              className:
                                "min-h-[44px] text-muted-foreground transition-colors hover:text-foreground",
                              children: "Back to sign in",
                            }),
                            (0, t.jsx)("button", {
                              type: "button",
                              onClick: B,
                              className:
                                "min-h-[44px] font-medium text-primary hover:underline",
                              children: "Resend code",
                            }),
                          ],
                        }),
                      ],
                    }),
                ],
              }),
              "signin" === N &&
                (0, t.jsxs)("p", {
                  className: "mt-6 text-center text-base text-muted-foreground",
                  children: [
                    "Don't have an account? ",
                    (0, t.jsx)(a.default, {
                      href: "/signup",
                      className: "font-semibold text-primary hover:underline",
                      children: "Sign up",
                    }),
                  ],
                }),
            ],
          }),
        });
      },
    ]);
  },
]);
