"""Command registry: each module adds its commands with `@command(group, name)`."""
from __future__ import annotations

import argparse
from typing import Callable

# (group, name) -> (handler(args, cfg), argument adder)
COMMANDS: dict[tuple[str, str], tuple[Callable, Callable[[argparse.ArgumentParser], None] | None]] = {}


def command(group: str, name: str, args: Callable[[argparse.ArgumentParser], None] | None = None):
    def wrap(fn):
        COMMANDS[(group, name)] = (fn, args)
        return fn
    return wrap
