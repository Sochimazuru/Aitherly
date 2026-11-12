(globalThis.TURBOPACK || (globalThis.TURBOPACK = [])).push([
  "object" == typeof document ? document.currentScript : void 0,
  702334,
  (e) => {
    "use strict";
    var t = e.i(843476),
      s = e.i(271645),
      r = e.i(333815),
      n = e.i(618566),
      a = e.i(975157);
    function l() {
      let e = (0, n.useParams)(),
        l = (0, n.useSearchParams)(),
        i = e.slug,
        c =
          "1" === l.get("_domain") ||
          (function () {
            let e = window.location.host;
            if (
              e.startsWith("localhost") ||
              e.startsWith("127.0.0.1") ||
              e.endsWith(".vercel.app")
            )
              return !1;
            let t = "https://www.prospo.io"
              .replace(/^https?:\/\//, "")
              .replace(/\/$/, "");
            return !t || e !== t;
          })(),
        o = "1" === l.get("demo"),
        [u, d] = (0, s.useState)(null),
        [p, m] = (0, s.useState)(!0),
        f = (0, s.useRef)(null),
        h = f.current ?? (f.current = (0, r.createClient)()),
        b = (0, s.useCallback)(async () => {
          try {
            let { data: e } = await h
              .from("websites")
              .select("id, business_name, html_content, user_id, slug")
              .eq("slug", i)
              .maybeSingle();
            if (!e || !e.html_content) return void m(!1);
            d(e), m(!1);
          } catch {
            m(!1);
          }
        }, [i, h]);
      (0, s.useEffect)(() => {
        b();
      }, [b]);
      let g = (0, s.useRef)(!1);
      if (
        ((0, s.useEffect)(() => {
          if (u?.slug && !g.current && !o && !c) {
            g.current = !0;
            try {
              fetch("/api/track-open", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  slug: u.slug,
                  referrer: document.referrer || null,
                }),
                keepalive: !0,
              }).catch(() => {});
            } catch {}
          }
        }, [u?.slug]),
        p)
      )
        return (0, t.jsx)("div", {
          className: "min-h-screen flex items-center justify-center bg-gray-50",
          children: (0, t.jsx)("div", {
            className:
              "animate-spin w-8 h-8 border-2 border-black border-t-transparent rounded-full",
          }),
        });
      u || (0, n.notFound)();
      let w = (0, a.sanitizeWebsiteHtml)(u.html_content, {
        preserveScripts: !0,
      }).replace(
        /<form\b([^>]*)>/gi,
        `<form$1><input type="hidden" name="website_slug" value="${u.slug}" />`,
      );
      return (0, t.jsx)("iframe", {
        srcDoc: w,
        className: "w-full min-h-screen border-0",
        title: u.business_name,
        sandbox:
          "allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation",
      });
    }
    e.s([
      "default",
      0,
      function () {
        return (0, t.jsx)(s.Suspense, {
          fallback: (0, t.jsx)("div", {
            className:
              "min-h-screen flex items-center justify-center bg-gray-50",
            children: (0, t.jsx)("div", {
              className:
                "animate-spin w-8 h-8 border-2 border-black border-t-transparent rounded-full",
            }),
          }),
          children: (0, t.jsx)(l, {}),
        });
      },
    ]);
  },
]);
