from __future__ import annotations

from fastapi.testclient import TestClient

from tests.conftest import TEST_TOKEN


def test_health_es_publico_y_minimo(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "version": "0.1.0"}


def test_runtime_exige_token_de_servicio(client: TestClient) -> None:
    assert client.get("/v1/runtime").status_code == 401
    wrong = client.get("/v1/runtime", headers={"Authorization": "Bearer otro-token"})
    assert wrong.status_code == 401


def test_runtime_informa_versiones_con_token_valido(client: TestClient) -> None:
    response = client.get("/v1/runtime", headers={"Authorization": f"Bearer {TEST_TOKEN}"})
    assert response.status_code == 200
    libraries = response.json()["libraries"]
    assert {"numpy", "scipy", "pandas", "scikit-learn"} <= libraries.keys()


def test_request_id_se_propaga_solo_si_es_seguro(client: TestClient) -> None:
    ok = client.get("/health", headers={"x-request-id": "req-12345678"})
    assert ok.headers["x-request-id"] == "req-12345678"
    unsafe = client.get("/health", headers={"x-request-id": "bad id {json}"})
    assert unsafe.headers["x-request-id"] != "bad id {json}"
