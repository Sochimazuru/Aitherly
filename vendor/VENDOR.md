# Vendored engines

| Engine | Upstream | Commit | Licence | Included |
|---|---|---|---|---|
| rea-video | https://github.com/JuneYaooo/rea-video | ac470773188574833b839be17abee6162201ddf9 | Apache-2.0 (`rea-video/LICENSE`, `rea-video/NOTICE`, unmodified) | `rea_video/` package, `pyproject.toml`, README |
| rea-toon | https://github.com/JuneYaooo/rea-toon | 115d4edfdf8f59e8999671ad1eeccc0e792bdd3c | PolyForm Noncommercial 1.0.0 (`rea-toon/LICENSE`, unmodified), commercial use by written permission: see `CONSENT-rea-toon.md` | `rea_toon/` package, `pyproject.toml`, README |

Left out: upstream `docs/` (≈92 MB of demo videos and images), `eval/`, `skills/`, `i18n/`. Source files are unmodified;
the worker installs both packages from these directories (`worker/Dockerfile`). To update, replace the package
directory from a new upstream commit and update this table.
