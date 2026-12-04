from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app

TEST_TOKEN = "t" * 40  # token sintético solo para tests


@pytest.fixture
def settings() -> Settings:
    return Settings(service_token=TEST_TOKEN, environment="test")


@pytest.fixture
def client(settings: Settings) -> TestClient:
    return TestClient(create_app(settings))
