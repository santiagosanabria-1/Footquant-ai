"""Autenticación servicio a servicio (apps/api → engine) con token compartido."""

from __future__ import annotations

import hmac
from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import Settings, get_settings

_bearer = HTTPBearer(auto_error=False)


def require_service_token(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> None:
    provided = credentials.credentials if credentials else ""
    # Comparación en tiempo constante.
    if not hmac.compare_digest(provided.encode(), settings.service_token.encode()):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token de servicio inválido",
            headers={"WWW-Authenticate": "Bearer"},
        )
