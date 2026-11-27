"""The command line turns expected stops into one clear line and an exit code, not a traceback."""
import pytest

from aitherly_studio import __main__ as m
from aitherly_studio.cli import COMMANDS
from aitherly_studio.ledger import BudgetExceeded
from aitherly_studio.llm import NoImage


@pytest.mark.parametrize("exc, text", [
    (BudgetExceeded("stage brand_cast: spent $6"), "budget"),
    (PermissionError("set `refs: approved`"), "refs: approved"),
    (NoImage("all models failed"), "all models failed"),
    (FileExistsError("already frozen"), "already frozen"),
    (ValueError("set `narrator: A`"), "narrator"),
])
def test_expected_stops_are_clean(monkeypatch, capsys, exc, text):
    def boom(args, cfg):
        raise exc
    monkeypatch.setitem(COMMANDS, ("test", "boom"), (boom, None))
    monkeypatch.setenv("STUDIO_ENV_FILE", "/nonexistent")
    assert m.main(["test", "boom"]) == 1
    err = capsys.readouterr().err
    assert text in err and "Traceback" not in err
