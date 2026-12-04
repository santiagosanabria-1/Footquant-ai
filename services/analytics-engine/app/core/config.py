"""Configuración del motor estadístico, validada al arrancar (fail fast)."""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field, ValidationError

ROOT_ENV = Path(__file__).resolve().parents[4] / ".env"


class Settings(BaseModel):
    service_token: str = Field(min_length=32)
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"
    port: int = Field(default=8000, ge=1, le=65535)
    environment: Literal["development", "test", "production"] = "development"


class InvalidSettingsError(RuntimeError):
    """Error de configuración que nombra variables, nunca sus valores."""


def _read_env_file(path: Path) -> dict[str, str]:
    """Lector mínimo de .env (KEY=VALUE, sin interpolación) para desarrollo local."""
    values: dict[str, str] = {}
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        values[key.strip()] = value.strip()
    return values


def load_settings(environ: dict[str, str] | None = None) -> Settings:
    source = dict(os.environ if environ is None else environ)
    if environ is None and source.get("NODE_ENV") != "production" and ROOT_ENV.exists():
        # El entorno real tiene prioridad sobre el archivo.
        source = {**_read_env_file(ROOT_ENV), **source}

    raw = {
        "service_token": source.get("ENGINE_SERVICE_TOKEN"),
        "log_level": source.get("ENGINE_LOG_LEVEL") or "INFO",
        "port": source.get("ENGINE_PORT") or 8000,
        "environment": source.get("NODE_ENV") or "development",
    }
    try:
        return Settings.model_validate(raw)
    except ValidationError as exc:
        names = {
            "service_token": "ENGINE_SERVICE_TOKEN",
            "log_level": "ENGINE_LOG_LEVEL",
            "port": "ENGINE_PORT",
            "environment": "NODE_ENV",
        }
        fields = sorted({names.get(str(err["loc"][0]), str(err["loc"][0])) for err in exc.errors()})
        raise InvalidSettingsError(
            f"Configuración inválida del motor: {', '.join(fields)}"
        ) from None


@lru_cache
def get_settings() -> Settings:
    return load_settings()
