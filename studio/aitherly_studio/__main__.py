"""`python -m aitherly_studio <group> <command>`."""
from __future__ import annotations

import argparse
import importlib
import sys

from .cli import COMMANDS
from .config import ConfigError, load_config
from .ledger import BudgetExceeded
from .llm import ModelError

MODULES = ["aitherly_studio.vault", "aitherly_studio.brand.spec", "aitherly_studio.brand.kit",
           "aitherly_studio.brand.guide", "aitherly_studio.voice.candidates"]


def build_parser() -> argparse.ArgumentParser:
    for m in MODULES:
        try:
            importlib.import_module(m)
        except ModuleNotFoundError as e:
            if not (e.name and m.startswith(e.name)):
                raise
    p = argparse.ArgumentParser(prog="aitherly_studio")
    groups = p.add_subparsers(dest="group", required=True)
    subs: dict[str, argparse._SubParsersAction] = {}
    for (group, name), (_, add) in sorted(COMMANDS.items()):
        if group not in subs:
            subs[group] = groups.add_parser(group).add_subparsers(dest="name", required=True)
        sp = subs[group].add_parser(name)
        if add:
            add(sp)
    return p


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    try:
        COMMANDS[(args.group, args.name)][0](args, load_config())
    except ConfigError as e:
        print(f"error: {e}", file=sys.stderr)
        return 2
    except BudgetExceeded as e:
        print(f"stopped on budget: {e}. Everything finished so far is kept; re-run to continue after raising the cap.", file=sys.stderr)
        return 1
    except (PermissionError, ModelError, FileExistsError, ValueError) as e:
        print(f"stopped: {e}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
