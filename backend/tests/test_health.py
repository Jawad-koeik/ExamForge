from fastapi.testclient import TestClient

from app.main import app


def test_health_reaches_the_real_database():
    response = TestClient(app).get("/health")

    assert response.status_code == 200
    assert response.json() == {"backend": "ok", "database": "ok"}
