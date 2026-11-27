"""The studio reads only STUDIO_ variables, never Aitherly's own (the wall between the studio and the live product)."""
import pytest

from aitherly_studio.config import ConfigError, load_config

V = {"STUDIO_VAULT_PATH": "/tmp/v", "STUDIO_ENV_FILE": "/nonexistent"}  # never read the real key file in tests


def test_reads_only_studio_vars():
    cfg = load_config({"STUDIO_OPENROUTER_API_KEY": "sk-studio", **V})
    assert cfg.openrouter_key == "sk-studio" and cfg.run_limit_usd == 10.0


def test_ignores_aitherly_key():
    cfg = load_config({"OPENROUTER_API_KEY": "sk-PROD", **V})
    assert cfg.openrouter_key == ""
    with pytest.raises(ConfigError, match="STUDIO_OPENROUTER_API_KEY"):
        cfg.require("openrouter_key")


def test_env_file_loaded(tmp_path):
    f = tmp_path / "studio.env"
    f.write_text("# comment\n\nSTUDIO_OPENROUTER_API_KEY=sk-file\nOPENROUTER_API_KEY=sk-PROD\n")
    cfg = load_config({"STUDIO_ENV_FILE": str(f), **V})
    assert cfg.openrouter_key == "sk-file"


def test_process_env_wins_over_file(tmp_path):
    f = tmp_path / "studio.env"
    f.write_text("STUDIO_OPENROUTER_API_KEY=sk-file\n")
    assert load_config({"STUDIO_ENV_FILE": str(f), "STUDIO_OPENROUTER_API_KEY": "sk-env", **V}).openrouter_key == "sk-env"


def test_model_override():
    cfg = load_config({"STUDIO_MODEL_VISION": "a/b, c/d", **V})
    assert cfg.models["vision"] == ["a/b", "c/d"]
    assert cfg.models["writer"][0] == "anthropic/claude-sonnet-5.5"


def test_defaults():
    cfg = load_config(V)
    assert cfg.stage_caps["brand_cast"] == 6.0 and cfg.openrouter_base == "https://openrouter.ai/api/v1"


def test_repr_hides_secrets():
    text = repr(load_config({"STUDIO_OPENROUTER_API_KEY": "sk-studio", "STUDIO_RUNPOD_API_KEY": "rp-secret", **V}))
    assert "sk-studio" not in text and "rp-secret" not in text
