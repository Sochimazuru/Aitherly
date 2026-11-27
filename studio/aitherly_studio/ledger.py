"""Budget ledger for one run: an append-only `ledger.jsonl`. Totals are rebuilt from the file, so a resumed run knows
what it already spent. `check` refuses a cost before it is incurred; `record` logs what was actually billed."""
from __future__ import annotations

import json
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

EPS = 1e-9


class BudgetExceeded(RuntimeError):
    pass


class Ledger:
    def __init__(self, run_dir: Path, limit_usd: float, stage_caps: dict[str, float]):
        self.run_dir = Path(run_dir)
        self.run_dir.mkdir(parents=True, exist_ok=True)
        self.path = self.run_dir / "ledger.jsonl"
        self.limit_usd = limit_usd
        self.stage_caps = dict(stage_caps)
        self._total = 0.0
        self._stages: dict[str, float] = defaultdict(float)
        if self.path.exists():
            for line in self.path.read_text().splitlines():
                if line.strip():
                    row = json.loads(line)
                    self._add(row["stage"], float(row["cost_usd"]))

    def _add(self, stage: str, cost: float) -> None:
        self._total += cost
        self._stages[stage] += cost

    def spent(self) -> float:
        return self._total

    def stage_spent(self, stage: str) -> float:
        return self._stages.get(stage, 0.0)

    def check(self, stage: str, estimate_usd: float) -> None:
        if self._total + estimate_usd > self.limit_usd + EPS:
            raise BudgetExceeded(f"run budget: spent ${self._total:.4f} + ${estimate_usd:.4f} would pass the ${self.limit_usd:.2f} cap")
        cap = self.stage_caps.get(stage)
        if cap is not None and self.stage_spent(stage) + estimate_usd > cap + EPS:
            raise BudgetExceeded(f"stage {stage}: spent ${self.stage_spent(stage):.4f} + ${estimate_usd:.4f} would pass the ${cap:.2f} cap")

    def record(self, stage: str, kind: str, cost_usd: float, **meta) -> None:
        row = {"ts": datetime.now(timezone.utc).isoformat(), "stage": stage, "kind": kind, "cost_usd": round(float(cost_usd), 6), "meta": meta}
        with self.path.open("a") as f:
            f.write(json.dumps(row) + "\n")
        self._add(stage, float(cost_usd))
