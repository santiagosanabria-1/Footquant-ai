from __future__ import annotations

import pytest

from app.core.config import InvalidSettingsError, load_settings


def test_carga_configuracion_valida() -> None:
    settings = load_settings({"ENGINE_SERVICE_TOKEN": "s" * 32, "ENGINE_PORT": "8100"})
    assert settings.port == 8100
    assert settings.log_level == "INFO"


def test_error_nombra_variables_sin_filtrar_valores() -> None:
    with pytest.raises(InvalidSettingsError) as info:
        load_settings({"ENGINE_SERVICE_TOKEN": "muy-corto-secreto"})
    message = str(info.value)
    assert "ENGINE_SERVICE_TOKEN" in message
    assert "muy-corto-secreto" not in message
