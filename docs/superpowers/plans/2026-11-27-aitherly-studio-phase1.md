# Aitherly Studio Phase 1 (Foundations + Brand Kit + Narrator) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `studio/` Python package inside the Aitherly repo, walled off from the live product, that can create the
vault, generate and consistency-check the *Like You're 5* brand kit, and produce three narrator candidates the owner
picks from, with every cent logged against a budget.

**Architecture:** A small, resumable command-line package (`python -m aitherly_studio <command>`). Each command writes
its outputs to disk (vault or run folder) and skips work already done, so a re-run never pays twice. All model calls go
through one OpenRouter client with per-role fallback chains and a budget ledger. Heavy audio work runs on a RunPod
machine that is always deleted afterwards. Nothing in this phase deploys anywhere.

**Tech Stack:** Python 3.12 (uv-managed), requests, PyYAML, jsonschema, Pillow, rembg (MIT, background removal),
pytest. OpenRouter (text, vision, image models). RunPod GraphQL API + SSH. Kokoro (Apache-2.0) and MOSS-TTS
(Apache-2.0) for voices.

**Spec:** `docs/superpowers/specs/2026-11-27-aitherly-studio-design.md` (sections 5, 7.0, 7.3, 8, 9, 10).

## Global Constraints

- Code lives only under `studio/` (plus the two repo files in Task 1). It never imports from or writes to `apps/`,
  `modules/`, `worker/` runtime state, the product database, or production secrets.
- Secrets: the studio reads **only `STUDIO_`-prefixed variables** (from the process environment or the env file at
  `STUDIO_ENV_FILE`, default `~/.config/aitherly/studio.env`). It must never read `OPENROUTER_API_KEY` or any other
  Aitherly variable. Secrets are never printed or logged.
- Budget: default hard cap **$10.00 per run** (`STUDIO_RUN_LIMIT_USD`); brand kit run cap **$10.00**; per-stage caps
  from config. A call that would exceed a cap is refused before it is made.
- Every model call and every rented-machine minute is written to the run's ledger (`ledger.jsonl`).
- RunPod machines are created per job and **always deleted** (normal exit, error or Ctrl-C).
- Licences: only Apache-2.0 / MIT / BSD components (Kokoro, MOSS-TTS, rembg); fonts only from the SIL Open Font
  Licence Google Fonts list in Task 6.
- Brand rules from the spec: teens and adults, playful never childish; **mascot + 3 recurring characters** who act and
  never speak; palette **6–8 colours**; **two fonts** (heading, body).
- Vault rules (spec §8): append before creating; one hub note per area; every note linked from its hub; no secrets.
- Run everything heavy on RunPod, never on the owner's PC. Unit tests are light and run locally.
- Branch: `feat/studio-phase1` from `feat/aitherly-production-transition`. Never `git add -A` at the repo root;
  `Product_lunch_vids/` is never committed.

## Review Focus

1. **A missing studio key while Aitherly's `OPENROUTER_API_KEY` is set**: the studio must refuse with a clear message,
   never fall back to the production key. (Task 1, `test_ignores_aitherly_key`)
2. **A brand-kit run that hits its budget halfway**: it must stop cleanly, keep every image already paid for, and a
   re-run must resume without regenerating them. (Task 2 `test_refuses_before_spending`, Task 7 `test_resume_skips_done`)
3. **Ctrl-C or a crash while a RunPod machine is up**: the machine must still be deleted. (Task 4, `test_terminates_on_error`)
4. **An image model that answers with text (a refusal) or a broken image**: retried, then marked failed in the review
   note, never a crash or a silent blank. (Task 3 `test_image_refusal_raises_no_image`, Task 7 `test_failed_image_flagged`)
5. **Re-running `vault init` on a vault the owner has edited**: nothing the owner wrote is overwritten. (Task 5,
   `test_init_never_overwrites`)

---

### Task 1: Package skeleton, config and the walls

**Files:**
- Create: `studio/pyproject.toml`, `studio/README.md`, `studio/aitherly_studio/__init__.py`,
  `studio/aitherly_studio/config.py`, `studio/aitherly_studio/__main__.py`
- Create: `scripts/vercel-ignore-studio.sh`
- Modify: `apps/web/vercel.json` (add `"ignoreCommand": "bash ../../scripts/vercel-ignore-studio.sh"`)
- Modify: `.gitignore` (add `studio/.venv/`, `studio/runs/`)
- Test: `studio/tests/test_config.py`, `studio/tests/test_vercel_ignore.py`

**Interfaces:**
- Produces: `Config` (frozen dataclass) and `load_config(env: Mapping[str, str] | None = None) -> Config`;
  `ConfigError(Exception)`. Fields: `openrouter_key: str`, `openrouter_base: str = "https://openrouter.ai/api/v1"`,
  `runpod_key: str` (may be empty until Task 4 is used), `vault_path: Path`, `runs_path: Path` (default `studio/runs`),
  `run_limit_usd: float = 10.0`, `stage_caps: dict[str, float]`, `models: dict[str, list[str]]`.
  `Config.require(*names: str) -> None` raises `ConfigError` naming the missing `STUDIO_*` variables.
- Default model chains (`STUDIO_MODEL_<ROLE>` overrides, comma-separated):
  `writer: anthropic/claude-sonnet-5.5,anthropic/claude-sonnet-4.5`;
  `vision: google/gemini-4-carbon,google/gemini-2.5-flash`;
  `image: google/gemini-2.5-flash-image,openai/gpt-image-1`;
  `cheap: google/gemini-2.5-flash-lite`.
- Default stage caps: `brand_propose: 1.0`, `brand_refs: 2.0`, `brand_cast: 6.0`, `brand_check: 1.0`, `voice: 2.0`.
- CLI entry: `python -m aitherly_studio <group> <command>` via argparse sub-commands; each later task registers its own.

- [ ] **Step 1: Write the failing tests**

```python
def test_reads_only_studio_vars():
    cfg = load_config({"STUDIO_OPENROUTER_API_KEY": "sk-studio", "STUDIO_VAULT_PATH": "/tmp/v"})
    assert cfg.openrouter_key == "sk-studio" and cfg.run_limit_usd == 10.0

def test_ignores_aitherly_key():
    cfg = load_config({"OPENROUTER_API_KEY": "sk-PROD", "STUDIO_VAULT_PATH": "/tmp/v"})
    assert cfg.openrouter_key == ""
    with pytest.raises(ConfigError, match="STUDIO_OPENROUTER_API_KEY"):
        cfg.require("openrouter_key")

def test_env_file_loaded(tmp_path):
    f = tmp_path / "studio.env"; f.write_text("STUDIO_OPENROUTER_API_KEY=sk-file\n")
    assert load_config({"STUDIO_ENV_FILE": str(f), "STUDIO_VAULT_PATH": "/tmp/v"}).openrouter_key == "sk-file"

def test_model_override():
    cfg = load_config({"STUDIO_MODEL_VISION": "a/b, c/d", "STUDIO_VAULT_PATH": "/tmp/v"})
    assert cfg.models["vision"] == ["a/b", "c/d"]

def test_repr_hides_secrets():
    assert "sk-studio" not in repr(load_config({"STUDIO_OPENROUTER_API_KEY": "sk-studio", "STUDIO_VAULT_PATH": "/tmp/v"}))
```

`test_vercel_ignore.py` builds a throwaway git repo in `tmp_path`, commits a base, then a second commit, sets
`VERCEL_GIT_PREVIOUS_SHA` to the base, runs the script from `<repo>/apps/web`, and asserts the exit code:

```python
@pytest.mark.parametrize("changed, code", [
    (["studio/x.py"], 0),                                  # only studio: skip the web build
    (["studio/x.py", "docs/superpowers/specs/a.md"], 0),   # studio + its docs: skip
    (["apps/web/page.tsx"], 1),                            # web change: build
    (["studio/x.py", "modules/blueprint/a.ts"], 1),        # mixed: build
])
def test_skip_only_studio_changes(tmp_path, changed, code): ...

def test_unknown_previous_sha_builds(tmp_path):            # missing/unknown base sha: always build (exit 1)
    ...
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd studio && uv run --python 3.12 pytest tests/test_config.py tests/test_vercel_ignore.py -q`
Expected: FAIL (modules and script missing).

- [ ] **Step 3: Implement**
  - `studio/pyproject.toml`: project `aitherly-studio`, `requires-python = ">=3.12"`, dependencies `requests`, `pyyaml`,
    `jsonschema`, `pillow`, `rembg[cpu]`; dev group `pytest`. Package dir `aitherly_studio`.
  - `config.py`: env file parsed as `KEY=VALUE` lines (ignore blanks and `#`); process env wins over the file; only
    keys starting with `STUDIO_` are read. `Config.__repr__` masks every field whose name ends in `_key`.
  - `scripts/vercel-ignore-studio.sh`: compare `VERCEL_GIT_PREVIOUS_SHA..HEAD` from the repo root
    (`git rev-parse --show-toplevel`); exit 0 only if the previous sha resolves and every changed path starts with
    `studio/` or `docs/superpowers/`; otherwise exit 1. (Vercel: exit 0 = skip build.)
  - `README.md`: what the studio is, the walls (one paragraph each), how to run tests, the `studio.env` keys.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd studio && uv run --python 3.12 pytest tests/test_config.py tests/test_vercel_ignore.py -q`
Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add studio/pyproject.toml studio/README.md studio/aitherly_studio studio/tests/test_config.py studio/tests/test_vercel_ignore.py scripts/vercel-ignore-studio.sh apps/web/vercel.json .gitignore
git commit -m "feat(studio): package skeleton, studio-only config, Vercel skip for studio-only changes"
```

---

### Task 2: Budget ledger

**Files:**
- Create: `studio/aitherly_studio/ledger.py`
- Test: `studio/tests/test_ledger.py`

**Interfaces:**
- Consumes: `Config.run_limit_usd`, `Config.stage_caps` (Task 1).
- Produces: `BudgetExceeded(RuntimeError)`; `Ledger(run_dir: Path, limit_usd: float, stage_caps: dict[str, float])` with
  `spent() -> float`, `stage_spent(stage: str) -> float`, `check(stage: str, estimate_usd: float) -> None` (raises
  `BudgetExceeded` naming the stage and both numbers), `record(stage: str, kind: str, cost_usd: float, **meta) -> None`
  (appends one JSON line to `run_dir/ledger.jsonl` with `ts`, `stage`, `kind`, `cost_usd`, `meta`). Totals are rebuilt
  from `ledger.jsonl` on construction, so a resumed run knows what it already spent.

- [ ] **Step 1: Write the failing tests**

```python
def test_records_and_totals(tmp_path):
    l = Ledger(tmp_path, 10.0, {"brand_cast": 6.0})
    l.record("brand_cast", "image", 0.04, model="m", item="mascot/front")
    assert l.spent() == pytest.approx(0.04) and l.stage_spent("brand_cast") == pytest.approx(0.04)

def test_refuses_before_spending(tmp_path):
    l = Ledger(tmp_path, 1.0, {"brand_cast": 0.10})
    l.record("brand_cast", "image", 0.08)
    with pytest.raises(BudgetExceeded, match="brand_cast"):
        l.check("brand_cast", 0.04)
    with pytest.raises(BudgetExceeded, match="run"):
        Ledger(tmp_path, 0.09, {}).check("other", 0.02)

def test_resume_rebuilds_totals(tmp_path):
    Ledger(tmp_path, 10.0, {}).record("voice", "pod_minutes", 0.25)
    assert Ledger(tmp_path, 10.0, {}).spent() == pytest.approx(0.25)
```

- [ ] **Step 2: Run to verify failure** — `cd studio && uv run pytest tests/test_ledger.py -q` → FAIL (no module).
- [ ] **Step 3: Implement `Ledger` in `ledger.py`** (append-only JSONL; floats summed from the file on init).
- [ ] **Step 4: Run to verify pass** — same command → PASS.
- [ ] **Step 5: Commit** — `git add studio/aitherly_studio/ledger.py studio/tests/test_ledger.py && git commit -m "feat(studio): budget ledger"`

---

### Task 3: OpenRouter client (text, vision, image)

**Files:**
- Create: `studio/aitherly_studio/llm.py`
- Test: `studio/tests/test_llm.py`

**Interfaces:**
- Consumes: `Config` (Task 1), `Ledger` (Task 2).
- Produces:
  - `ModelError(RuntimeError)`, `NoImage(ModelError)`.
  - `should_fallback(status: int | str, message: str = "") -> bool`: same rule as
    `worker/pipeline/clients.py:should_fallback` (timeout, 0, 404, 429, ≥500, or a provider safety block move on).
  - `@dataclass Result: text: str; model: str; cost_usd: float; images: list[bytes]`.
  - `chat(cfg, ledger, *, role: str, stage: str, messages: list[dict], images: list[Path] = (), json_mode: bool = False,
    estimate_usd: float = 0.02, http=requests) -> Result` — tries `cfg.models[role]` in order; calls
    `ledger.check(stage, estimate_usd)` before each attempt and `ledger.record(stage, "llm", cost, model=…, role=…)`
    after each billed attempt; images are sent as base64 data URLs; cost from `usage.cost` (0 if absent).
  - `image(cfg, ledger, *, stage: str, prompt: str, refs: list[Path] = (), estimate_usd: float = 0.05, http=requests)
    -> Result` — role `image`, `modalities: ["image","text"]`; decodes PNG/JPEG data URLs from the response's
    `message.images`; raises `NoImage` if none decode (after trying every model in the chain).
  - `parse_json(text: str) -> dict` — accepts a bare object or one wrapped in a ```json fence.

- [ ] **Step 1: Write the failing tests** (a fake `http` whose `post` returns queued responses)

```python
def test_falls_back_on_429_and_logs_both(tmp_path):
    http = FakeHTTP([resp(429, {}), resp(200, ok_text("hi", model="b", cost=0.01))])
    r = chat(cfg(models={"writer": ["a", "b"]}), Ledger(tmp_path, 10, {}), role="writer", stage="s",
             messages=[{"role": "user", "content": "x"}], http=http)
    assert (r.text, r.model) == ("hi", "b") and http.models_called == ["a", "b"]

def test_does_not_fall_back_on_400(tmp_path):
    with pytest.raises(ModelError):
        chat(cfg(models={"writer": ["a", "b"]}), Ledger(tmp_path, 10, {}), role="writer", stage="s",
             messages=[], http=FakeHTTP([resp(400, {"error": {"message": "bad request"}})]))

def test_budget_checked_before_call(tmp_path):
    http = FakeHTTP([])
    with pytest.raises(BudgetExceeded):
        chat(cfg(), Ledger(tmp_path, 0.01, {}), role="writer", stage="s", messages=[], estimate_usd=0.02, http=http)
    assert http.models_called == []

def test_image_decodes_png(tmp_path):
    r = image(cfg(models={"image": ["m"]}), Ledger(tmp_path, 10, {}), stage="s", prompt="p",
              http=FakeHTTP([resp(200, ok_image(PNG_1PX))]))
    assert r.images[0][:8] == b"\x89PNG\r\n\x1a\n"

def test_image_refusal_raises_no_image(tmp_path):
    with pytest.raises(NoImage):
        image(cfg(models={"image": ["m1", "m2"]}), Ledger(tmp_path, 10, {}), stage="s", prompt="p",
              http=FakeHTTP([resp(200, ok_text("I can't make that")), resp(200, ok_text("no"))]))

def test_parse_json_fenced():
    assert parse_json('```json\n{"a": 1}\n```') == {"a": 1}
```

- [ ] **Step 2: Run to verify failure** — `cd studio && uv run pytest tests/test_llm.py -q` → FAIL.
- [ ] **Step 3: Implement `llm.py`** (requests POST to `{base}/chat/completions`, `Authorization: Bearer`, timeout 180 s,
  provider preference `{"data_collection": "deny"}` as the worker does).
- [ ] **Step 4: Run to verify pass** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(studio): OpenRouter client with fallbacks, ledger and image output"`

---

### Task 4: RunPod launcher (machines that always get deleted)

**Files:**
- Create: `studio/aitherly_studio/runpod.py`
- Test: `studio/tests/test_runpod.py`

**Interfaces:**
- Consumes: `Config.runpod_key` (Task 1, `STUDIO_RUNPOD_API_KEY`), `Ledger` (Task 2).
- Produces:
  - `@dataclass Pod: id: str; host: str; port: int; cost_per_hr: float`.
  - `PODS = {"cpu": [("cpu3c-16-32", "CPU")], "gpu": ["NVIDIA RTX A5000", "NVIDIA GeForce RTX 4090", "NVIDIA RTX A6000",
    "NVIDIA RTX PRO 6000 Blackwell Server Edition"]}` tried in order; image
    `runpod/pytorch:2.4.0-py3.11-cuda12.4.1-devel-ubuntu22.04`; community cloud first, then secure; public IP + SSH.
  - `@contextmanager machine(cfg, ledger, *, kind: Literal["cpu","gpu"], stage: str, name: str, gql=None, clock=time)
    -> Iterator[Pod]` — creates, waits for SSH (≤ 6 min), yields; on exit (any reason, including
    `KeyboardInterrupt`) terminates the pod and records `pod_minutes` cost = minutes × `cost_per_hr` / 60.
  - `ssh(pod: Pod, cmd: str, *, timeout: int = 3600) -> str`, `put(pod, local: Path, remote: str)`,
    `get(pod, remote: str, local: Path)` — subprocess `ssh`/`scp` with the key at
    `STUDIO_SSH_KEY` (default `~/.ssh/aitherly_runpod`), `StrictHostKeyChecking=no`.

- [ ] **Step 1: Write the failing tests** (fake `gql` callable recording queries; fake clock)

```python
def test_terminates_on_error(tmp_path):
    gql = FakeGQL(deploy_ok=True, ports=[("1.2.3.4", 22022)])
    with pytest.raises(RuntimeError):
        with machine(cfg(), Ledger(tmp_path, 10, {}), kind="gpu", stage="voice", name="t", gql=gql, clock=FakeClock()):
            raise RuntimeError("boom")
    assert gql.terminated == [gql.pod_id]

def test_terminates_on_ctrl_c(tmp_path): ...            # same, raising KeyboardInterrupt

def test_tries_next_gpu_on_supply_error(tmp_path):
    gql = FakeGQL(supply_errors=1, ports=[("1.2.3.4", 22022)])
    with machine(cfg(), Ledger(tmp_path, 10, {}), kind="gpu", stage="voice", name="t", gql=gql, clock=FakeClock()):
        pass
    assert gql.gpus_tried[:2] == ["NVIDIA RTX A5000", "NVIDIA GeForce RTX 4090"]

def test_records_pod_minutes(tmp_path):
    l = Ledger(tmp_path, 10, {})
    with machine(cfg(), l, kind="cpu", stage="voice", name="t", gql=FakeGQL(cost=0.30, ports=[("h", 1)]),
                 clock=FakeClock(minutes=10)):
        pass
    assert l.stage_spent("voice") == pytest.approx(0.05)
```

- [ ] **Step 2: Run to verify failure** → FAIL.
- [ ] **Step 3: Implement `runpod.py`** (GraphQL POST to `https://api.runpod.io/graphql` with the key as a bearer header,
  never in the URL or logs; public key from `STUDIO_SSH_KEY` + `.pub` passed as `PUBLIC_KEY`).
- [ ] **Step 4: Run to verify pass** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(studio): RunPod machines that are always deleted"`

---

### Task 5: The vault

**Files:**
- Create: `studio/aitherly_studio/vault.py`, `studio/aitherly_studio/vault_templates/` (one Markdown file per hub note)
- Test: `studio/tests/test_vault.py`

**Interfaces:**
- Consumes: `Config.vault_path` (Task 1).
- Produces:
  - `HUBS = ["Channel.md", "brand/Brand.md", "jobs/Jobs.md", "topics/Topics.md", "videos/Videos.md",
    "lessons/Lessons.md", "daily/Daily.md"]` and folders `topics/inbox`, `topics/done`, `brand/assets`.
  - `init_vault(path: Path) -> list[str]` — creates missing folders and hub notes from templates; returns the
    created paths; **never overwrites an existing file**; runs `git init` if `path/.git` is missing.
  - `append(path: Path, note: str, text: str, *, hub: str | None = None) -> Path` — appends to the note (creating it
    only if absent); when created and `hub` is given, appends a `[[note-name]]` link to that hub.
  - `daily(path: Path, when: datetime, title: str, body: str) -> Path` — writes to `daily/YYYY-MM-DD.md`, keeping an
    `## Index` list at the top (one `- HH:MM title` line per entry) above the detailed entries.
  - `read_frontmatter(note: Path) -> dict` / `write_frontmatter(note: Path, data: dict) -> None` (YAML between `---`).
  - `Channel.md` template text states: channel *Like You're 5*, audience teens and adults (not made for kids), tech
    explainers + space storytelling, one narrator, characters act never speak, links to every hub.
- CLI: `python -m aitherly_studio vault init`.

- [ ] **Step 1: Write the failing tests**

```python
def test_init_creates_hubs(tmp_path):
    created = init_vault(tmp_path)
    assert "Channel.md" in created and (tmp_path / "brand/Brand.md").exists() and (tmp_path / ".git").exists()
    assert "[[Brand]]" in (tmp_path / "Channel.md").read_text()

def test_init_never_overwrites(tmp_path):
    init_vault(tmp_path); (tmp_path / "Channel.md").write_text("owner edit")
    assert init_vault(tmp_path) == [] and (tmp_path / "Channel.md").read_text() == "owner edit"

def test_append_links_new_note_once(tmp_path):
    init_vault(tmp_path)
    append(tmp_path, "lessons/hooks.md", "a", hub="lessons/Lessons.md")
    append(tmp_path, "lessons/hooks.md", "b", hub="lessons/Lessons.md")
    assert (tmp_path / "lessons/Lessons.md").read_text().count("[[hooks]]") == 1

def test_daily_index_on_top(tmp_path):
    init_vault(tmp_path)
    d = datetime(2026, 11, 28, 9, 5)
    daily(tmp_path, d, "Brand refs made", "..."); daily(tmp_path, d.replace(hour=10), "Cast made", "...")
    t = (tmp_path / "daily/2026-11-28.md").read_text()
    assert t.index("- 09:05 Brand refs made") < t.index("- 10:00 Cast made") < t.index("### 09:05")
```

- [ ] **Step 2: Run to verify failure** → FAIL.
- [ ] **Step 3: Implement `vault.py` and the templates.**
- [ ] **Step 4: Run to verify pass** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(studio): vault with hubs, append-before-create and daily notes"`

---

### Task 6: Brand spec (what the brand is, validated)

**Files:**
- Create: `studio/aitherly_studio/brand/__init__.py`, `studio/aitherly_studio/brand/spec.py`,
  `studio/aitherly_studio/brand/prompts/propose.md`
- Test: `studio/tests/test_brand_spec.py`

**Interfaces:**
- Consumes: `chat`, `parse_json` (Task 3); `append`, `write_frontmatter` (Task 5).
- Produces:
  - `FONTS = {"heading": ["Baloo 2", "Fredoka", "Nunito", "Poppins", "Lexend", "Outfit"], "body": ["Nunito", "Inter",
    "Lexend", "Atkinson Hyperlegible", "Source Sans 3"]}` (all SIL OFL on Google Fonts).
  - `validate_spec(spec: dict) -> list[str]` (empty = valid). Rules: `palette` 6–8 items each `{name, hex
    (#RRGGBB), role}`; roles include `background`, `primary`, `accent`, `text`; `fonts.heading`/`fonts.body` from
    `FONTS`; `line_weight_px` 2–8; `corner_style` in `{"rounded","soft","sharp"}`; `cast` exactly 4 entries, exactly
    one with `mascot: true`, each `{id (slug), name, role, personality, look}`; `tone` mentions neither "kids" nor
    "children" as the audience.
  - `propose_brand(cfg, ledger, vault: Path, *, feedback: str = "") -> dict` — role `writer`, stage `brand_propose`;
    prompt in `prompts/propose.md` gives the channel facts from `Channel.md` and asks for JSON matching the rules;
    up to 3 attempts, re-asking with the validator's errors; writes the result to `brand/spec.json` and a readable
    summary to `brand/Brand.md` (frontmatter `status: proposed`). Skips if `brand/spec.json` exists unless
    `feedback` is given (owner feedback triggers a revision).
- CLI: `brand propose [--feedback TEXT]`.

- [ ] **Step 1: Write the failing tests**

```python
def test_valid_spec_passes(): assert validate_spec(GOOD_SPEC) == []

@pytest.mark.parametrize("mutate, msg", [
    (lambda s: s["palette"].pop(), "6"),                          # 5 colours
    (lambda s: s["fonts"].update(heading="Comic Sans MS"), "font"),
    (lambda s: s["cast"].append(dict(s["cast"][0], id="extra")), "4"),
    (lambda s: [c.update(mascot=False) for c in s["cast"]], "mascot"),
    (lambda s: s["palette"][0].update(hex="red"), "hex"),
])
def test_rejects_bad_spec(mutate, msg): ...

def test_propose_retries_with_errors(tmp_path):
    fake_chat = FakeChat([json.dumps(BAD_SPEC), json.dumps(GOOD_SPEC)])
    spec = propose_brand(cfg(), Ledger(tmp_path, 10, {}), init(tmp_path), chat=fake_chat)
    assert spec == GOOD_SPEC and "palette" in fake_chat.prompts[1]
    assert read_frontmatter(tmp_path / "brand/Brand.md")["status"] == "proposed"
```

(`propose_brand` takes an optional `chat=` parameter defaulting to `llm.chat` so tests can inject a fake.)

- [ ] **Step 2: Run to verify failure** → FAIL.
- [ ] **Step 3: Implement `spec.py` and `prompts/propose.md`.**
- [ ] **Step 4: Run to verify pass** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(studio): validated brand spec proposal"`

---

### Task 7: Brand images (style references + character sheets, consistency-checked, resumable)

**Files:**
- Create: `studio/aitherly_studio/brand/kit.py`, `studio/aitherly_studio/brand/prompts/style_ref.md`,
  `studio/aitherly_studio/brand/prompts/character.md`, `studio/aitherly_studio/brand/prompts/check.md`
- Test: `studio/tests/test_kit.py`

**Interfaces:**
- Consumes: `image`, `chat`, `parse_json`, `NoImage` (Task 3); `Ledger` (Task 2); vault helpers (Task 5);
  `brand/spec.json` (Task 6).
- Produces:
  - `STYLE_SCENES = ["a tech scene: a friendly computer chip character next to a server rack",
    "a space scene: a small planet, a ringed gas giant and stars", "an everyday scene: a phone, a city street and a
    satellite overhead"]` (3 style references).
  - `SHEET = {"views": ["front", "side", "back"], "poses": ["idle", "pointing", "walking", "thinking", "surprised-jump",
    "presenting"], "expressions": ["happy", "curious", "surprised", "worried", "proud"]}` (14 images per character).
  - `make_style_refs(cfg, ledger, vault) -> list[Path]` — stage `brand_refs`; writes
    `brand/assets/style/ref-{1..3}.webp`.
  - `make_cast(cfg, ledger, vault) -> dict[str, list[Path]]` — stage `brand_cast`; requires `Brand.md` frontmatter
    `refs: approved`; for each character makes `front` first (attaching the style refs), then the other 13 attaching
    the style refs and that character's `front`; writes `brand/assets/cast/<id>/<item>.png` with a transparent
    background (rembg) plus a `.webp` preview.
  - `check_image(cfg, ledger, img: Path, refs: list[Path], expect: str) -> dict` — stage `brand_check`; role `vision`;
    returns `{"same_character": bool, "style_match": int (1–5), "defects": [str]}`; pass = same_character and
    style_match ≥ 4 and no defects.
  - Each image: up to 3 generations; the first that passes `check_image` is kept; if none pass, the best-scoring is
    kept and listed under `## Needs a look` in `brand/review.md`; `NoImage` after all tries is listed under
    `## Failed`. Already-existing outputs are skipped (resume).
  - `write_review(vault) -> Path` — `brand/review.md` with the palette swatches (as hex list), fonts, every image
    embedded as `![[...]]`, and the two lists above.
- CLI: `brand refs`, `brand cast`, `brand review`.

- [ ] **Step 1: Write the failing tests** (fake `image` returning a small PNG; fake `chat` returning check JSON)

```python
def test_cast_needs_refs_approved(tmp_path): ...            # raises with "refs: approved" in the message

def test_resume_skips_done(tmp_path):
    v = kit_vault(tmp_path, refs_approved=True); fake = FakeImage()
    make_cast(cfg(), Ledger(tmp_path, 10, {}), v, image=fake, chat=passing_check)
    n = fake.calls
    make_cast(cfg(), Ledger(tmp_path, 10, {}), v, image=fake, chat=passing_check)
    assert n == 4 * 14 and fake.calls == n

def test_front_attached_to_other_views(tmp_path):
    fake = FakeImage(); make_cast(..., image=fake, chat=passing_check)
    side = fake.call_for("mascot", "side")
    assert any(p.name == "front.png" for p in side.refs)

def test_retries_then_flags_low_score(tmp_path):
    make_cast(..., image=FakeImage(), chat=FakeChat([FAIL_CHECK] * 3 + [PASS_CHECK] * 999))
    assert "Needs a look" in (v / "brand/review.md").read_text()

def test_failed_image_flagged(tmp_path):
    make_cast(..., image=FakeImage(raise_no_image_for={("mascot", "back")}), chat=passing_check)
    assert "mascot/back" in section(v / "brand/review.md", "Failed")

def test_budget_stop_keeps_done(tmp_path):
    l = Ledger(tmp_path, 10, {"brand_cast": 0.20})            # FakeImage charges 0.05 per image
    with pytest.raises(BudgetExceeded):
        make_cast(cfg(), l, v, image=FakeImage(cost=0.05), chat=passing_check)
    assert len(list((v / "brand/assets/cast").rglob("*.png"))) == 4
```

(`make_style_refs`/`make_cast` take optional `image=` and `chat=` parameters defaulting to the Task 3 functions.)

- [ ] **Step 2: Run to verify failure** → FAIL.
- [ ] **Step 3: Implement `kit.py` and the three prompts.** Prompts state the spec's palette hexes, line weight and
  corner style, "flat vector illustration, clean shapes, no text, no logos", the audience (teens and adults, playful
  not childish) and, for characters, "plain light background, whole body in frame, one character only".
- [ ] **Step 4: Run to verify pass** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(studio): brand style refs and character sheets with consistency checks"`

---

### Task 8: Style guide and brand approval

**Files:**
- Create: `studio/aitherly_studio/brand/guide.py`
- Test: `studio/tests/test_guide.py`

**Interfaces:**
- Consumes: `brand/spec.json` (Task 6), cast outputs (Task 7), vault helpers (Task 5).
- Produces:
  - `write_style_guide(vault) -> Path` — `brand/style-guide.md`, the note every future maker reads: palette with
    roles, fonts and sizes (heading 64/48/36 px, body 28 px, caption 40 px bold with 6 px outline in the `text` colour
    on `background`), line weight, corner style, safe margins (5% each side), caption style (max 2 lines, 32
    characters per line), lower-third spec, thumbnail rules (max 4 words, one character, one bright accent), and
    the cast table (id, name, role, personality, link to sheet).
  - `brand_status(vault) -> str` — one of `proposed`, `refs-approved`, `approved`; `approved` requires
    `Brand.md` frontmatter `status: approved` **and** no items under `## Failed` in `review.md`.
- CLI: `brand guide`, `brand status`.

- [ ] **Step 1: Write the failing tests**

```python
def test_guide_lists_every_cast_member(tmp_path):
    t = write_style_guide(kit_done(tmp_path)).read_text()
    assert all(c["name"] in t for c in GOOD_SPEC["cast"]) and "#" + GOOD_SPEC["palette"][0]["hex"][1:] in t

def test_status_not_approved_with_failures(tmp_path):
    v = kit_done(tmp_path, failed=["mascot/back"]); write_frontmatter(v / "brand/Brand.md", {"status": "approved"})
    assert brand_status(v) != "approved"
```

- [ ] **Step 2: Run to verify failure** → FAIL.
- [ ] **Step 3: Implement `guide.py`.**
- [ ] **Step 4: Run to verify pass** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(studio): brand style guide and approval status"`

---

### Task 9: Narrator candidates and freeze

**Files:**
- Create: `studio/aitherly_studio/voice/__init__.py`, `studio/aitherly_studio/voice/candidates.py`,
  `studio/aitherly_studio/voice/remote/kokoro_say.py`, `studio/aitherly_studio/voice/remote/moss_say.py`,
  `studio/aitherly_studio/voice/remote/setup.sh`
- Test: `studio/tests/test_voice.py`

**Interfaces:**
- Consumes: `machine`, `ssh`, `put`, `get` (Task 4); `Ledger` (Task 2); vault helpers (Task 5).
- Produces:
  - `SAMPLE = ("Right now, about thirty satellites are flying over your head, and every one of them is shouting the "
    "time. Your phone is quietly listening. By comparing those tiny time differences, it works out exactly where "
    "you are, to within a few metres. Here's how that actually works, like you're five.")`
  - `CANDIDATES = [{"id": "A", "engine": "kokoro", "voice": "am_michael", "speed": 1.0},
    {"id": "B", "engine": "kokoro", "voice": "bf_emma", "speed": 1.0},
    {"id": "C", "engine": "moss", "reference": "A", "seed": 21}]` (C re-voices candidate A's sample through MOSS-TTS
    for a richer, more natural read of a designed, non-human-sourced voice).
  - `make_candidates(cfg, ledger, vault, *, machine=runpod.machine) -> list[Path]` — stage `voice`; one GPU machine;
    `setup.sh` installs Kokoro (`kokoro` pip package) and MOSS-TTS from its official repo at a pinned commit recorded in
    the script; writes `brand/voice/candidate-{A,B,C}.wav` (24 kHz mono) and a note `brand/voice/Voice.md` listing them
    with frontmatter `narrator: ""`. Skips candidates that already exist.
  - `freeze_voice(vault) -> Path` — reads `narrator` (must be `A`, `B` or `C`), writes `brand/voice/voice.lock.json`
    with the candidate's full parameters, engine, pinned commit and the SHA-256 of its sample; refuses to overwrite an
    existing lock unless `--force` (changing the narrator later is a deliberate act).
  - Before writing `setup.sh`: read the MOSS-TTS README at its official repo and pin (a) the commit, (b) the exact
    inference entry point for "generate speech in the voice of this reference clip". Record both at the top of
    `moss_say.py`. If MOSS-TTS cannot run on the chosen GPU class, candidate C uses Kokoro `af_heart` instead, and the
    note says so.
- CLI: `voice candidates`, `voice freeze [--force]`.

- [ ] **Step 1: Write the failing tests** (fake `machine` context manager; fake `ssh`/`get` that create WAV files)

```python
def test_candidates_written_and_pod_closed(tmp_path):
    fm = FakeMachine(); paths = make_candidates(cfg(), Ledger(tmp_path, 10, {}), init(tmp_path), machine=fm)
    assert [p.name for p in paths] == ["candidate-A.wav", "candidate-B.wav", "candidate-C.wav"] and fm.closed

def test_freeze_requires_choice(tmp_path):
    with pytest.raises(ValueError, match="narrator"): freeze_voice(voices_made(tmp_path, narrator=""))

def test_freeze_writes_lock_and_refuses_overwrite(tmp_path):
    v = voices_made(tmp_path, narrator="B"); lock = json.loads(freeze_voice(v).read_text())
    assert lock["engine"] == "kokoro" and lock["voice"] == "bf_emma" and len(lock["sample_sha256"]) == 64
    write_frontmatter(v / "brand/voice/Voice.md", {"narrator": "A"})
    with pytest.raises(FileExistsError): freeze_voice(v)
```

- [ ] **Step 2: Run to verify failure** → FAIL.
- [ ] **Step 3: Implement `candidates.py`, the remote scripts and `setup.sh`.**
- [ ] **Step 4: Run to verify pass** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(studio): narrator candidates on a rented GPU and voice freeze"`

---

### Task 10: Live run with the owner (the real brand kit)

No new code; this produces the real kit with real money, through the gates. Prerequisites: the owner has saved
`STUDIO_OPENROUTER_API_KEY` (a key with its own credit limit), `STUDIO_RUNPOD_API_KEY` and `STUDIO_VAULT_PATH`
in `~/.config/aitherly/studio.env`.

- [ ] **Step 1:** `python -m aitherly_studio vault init` → hubs created; open the vault in Obsidian to confirm.
- [ ] **Step 2:** `python -m aitherly_studio brand propose` → `brand/Brand.md` shows palette, fonts, cast. **Owner gate:**
  owner reads it; any feedback goes back via `brand propose --feedback "..."`.
- [ ] **Step 3:** `python -m aitherly_studio brand refs` → 3 style references. **Owner gate:** owner sets
  `refs: approved` in `Brand.md` (or asks for a re-run with feedback).
- [ ] **Step 4:** `python -m aitherly_studio brand cast` then `brand review` and `brand guide` → 56 character images
  and `review.md`. Expected spend ≤ $10 (check `studio/runs/<run>/ledger.jsonl`).
- [ ] **Step 5:** `python -m aitherly_studio voice candidates` → three WAVs; confirm in RunPod that no pod is left
  running. **Owner gate:** owner listens and sets `narrator:` in `brand/voice/Voice.md`; then `voice freeze`.
- [ ] **Step 6:** **Owner gate:** owner sets `status: approved` in `Brand.md`; `brand status` prints `approved`.
- [ ] **Step 7:** Commit the vault (in its own private repo, not the Aitherly repo):
  `git -C "$STUDIO_VAULT_PATH" add -A && git -C "$STUDIO_VAULT_PATH" commit -m "brand kit v1"`.
- [ ] **Step 8:** Write the run summary (spend by stage, images retried or flagged, pod minutes) as a daily note via
  `vault.daily`, and report it to the owner.

---

## Deferred from the spec's Phase 1 list (and why)

- **The studio's own Render service and database:** nothing in Phase 1 runs unattended, so they arrive with the
  scheduler (Phase 5). The walls that matter now (studio-only secrets, Vercel skip, no product imports) are in Task 1.
- **Layered character parts (separate head/arms):** split when the illustrated maker (Phase 2) defines exactly which
  parts it animates; Phase 1 delivers whole-pose transparent PNGs.
- **Intro sting and end-screen animation:** built by the editor in Phase 2 from the approved style guide.
- **Thumbnail template:** built by the packager (Phase 4); its rules are fixed now in the style guide (Task 8).
- **VoiceStudio/OmniVoice dropped from the narrator test:** it only runs on the owner's PC, and the spec says the PC
  only views. Candidates are Kokoro (two voices) and MOSS-TTS, all runnable on rented machines.
