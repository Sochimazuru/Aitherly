# HAR capture protocol (Part C, not yet executed)

No owner-authorized test accounts were supplied, so no HAR was captured. Run this procedure once the owners provide test accounts and confirm the environment.

## Rules

1. **Test data only:** use dedicated test accounts, fake business names and a throwaway BYOK key with a spend cap that is revoked straight after.
2. **Production safety:** capture against production only with written owner consent. Do not touch other users' resources.
3. **Storage:** keep raw HARs outside any git repository, for example `~/aitherly-har-raw/`, and delete them after redaction.
4. **Redaction:** run the redaction script below before anything leaves the capture machine. Commit only `*.redacted.har`, and only under `research/<product>/har/`.

## Flows

* **VisionPeek:**
  1. Sign in.
  2. Create a design.
  3. Generate a screen.
  4. Edit text in place.
  5. Duplicate and reorder elements.
  6. Use AI element edit.
  7. Export to Figma (also save the `.visionpeek.json`).
  8. Save a BYOK key, then switch provider.
  9. Delete the key.
  10. Open account usage.
* **Prospo:**
  1. Sign in.
  2. Start an agent run.
  3. Send a follow-up.
  4. Stop a run.
  5. Open run history.
  6. Observe the live view for 60 s with DevTools "WS" frames recorded.
  7. Open My sites.
  8. Open Billing and Settings.

In Chrome DevTools, enable *Preserve log* and *Disable cache*, then export with **"Save all as HAR (sanitized)"** and run the script anyway.

## Redaction

The script below has been reviewed. It is not run here.

```python
# redact_har.py  —  python3 -I redact_har.py in.har out.redacted.har
import json, re, sys
SENSITIVE_HDR = {"authorization","cookie","set-cookie","apikey","x-api-key","x-supabase-auth","proxy-authorization"}
SENSITIVE_KEY = re.compile(r"(api_?key|apikey|token|secret|password|passwd|session|jwt|email|phone|access|refresh|card|iban)", re.I)
JWT = re.compile(r"eyJ[\w-]+\.[\w-]+\.[\w-]+"); KEYLIKE = re.compile(r"\b(sk|pk|rk)[-_][A-Za-z0-9_-]{12,}|AIza[0-9A-Za-z_-]{20,}")
EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
def scrub_text(s): return EMAIL.sub("<email>", KEYLIKE.sub("<key>", JWT.sub("<jwt>", s)))
def scrub_json(o):
    if isinstance(o, dict): return {k: ("<redacted>" if SENSITIVE_KEY.search(k) else scrub_json(v)) for k, v in o.items()}
    if isinstance(o, list): return [scrub_json(v) for v in o]
    return scrub_text(o) if isinstance(o, str) else o
def scrub_body(t):
    try: return json.dumps(scrub_json(json.loads(t)))
    except Exception: return scrub_text(t)
har = json.load(open(sys.argv[1]))
for e in har["log"]["entries"]:
    for side in ("request", "response"):
        r = e[side]
        r["headers"] = [h if h["name"].lower() not in SENSITIVE_HDR else {**h, "value": "<redacted>"} for h in r.get("headers", [])]
        r["cookies"] = []
    e["request"]["url"] = scrub_text(re.sub(r"([?&](access_token|token|apikey|code)=)[^&]+", r"\1<redacted>", e["request"]["url"]))
    for q in e["request"].get("queryString", []):
        if SENSITIVE_KEY.search(q["name"]): q["value"] = "<redacted>"
    pd = e["request"].get("postData")
    if pd and "text" in pd: pd["text"] = scrub_body(pd["text"])
    c = e["response"].get("content", {})
    if "text" in c: c["text"] = scrub_body(c["text"])
    for m in e.get("_webSocketMessages", []): m["data"] = scrub_body(m.get("data", ""))
json.dump(har, open(sys.argv[2], "w"), indent=1)
```

After redaction:

* `grep -Ei 'eyJ|sk-|AIza|@|cookie' out.redacted.har` must return nothing unexpected.
* Then correlate each entry with the source call sites listed in [08](08-authenticated-api-inventory.md).
