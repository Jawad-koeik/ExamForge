def test_health_reaches_the_real_database(client):
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"backend": "ok", "database": "ok"}
