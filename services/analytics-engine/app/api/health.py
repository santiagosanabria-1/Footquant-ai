from __future__ import annotations

from importlib.metadata import version
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.core.security import require_service_token

router = APIRouter()

SERVICE_VERSION = "0.1.0"


class Liveness(BaseModel):
    status: Literal["ok"]
    version: str


class RuntimeInfo(BaseModel):
    """Versiones exactas del runtime: parte del registro de reproducibilidad (ADR-0005)."""

    version: str
    libraries: dict[str, str]


@router.get("/health", response_model=Liveness, tags=["health"])
def health() -> Liveness:
    """Liveness público: no expone información sensible."""
    return Liveness(status="ok", version=SERVICE_VERSION)


@router.get(
    "/v1/runtime",
    response_model=RuntimeInfo,
    tags=["runtime"],
    dependencies=[Depends(require_service_token)],
)
def runtime_info() -> RuntimeInfo:
    libraries = ["fastapi", "pydantic", "numpy", "pandas", "scipy", "scikit-learn"]
    return RuntimeInfo(
        version=SERVICE_VERSION, libraries={name: version(name) for name in libraries}
    )
