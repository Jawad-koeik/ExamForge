from datetime import timedelta

import jwt
import pytest
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.auth import COOKIE_NAME
from app.config import settings
from app.database import engine
from app.models import FailedLogin, User, utc_now

EMAIL = "sara@example.com"
PASSWORD = "correct horse battery"


def signup(client, email=EMAIL, password=PASSWORD):
    return client.post("/auth/signup", json={"email": email, "password": password})


def login(client, email=EMAIL, password=PASSWORD):
    return client.post("/auth/login", json={"email": email, "password": password})


def test_signup_logs_the_user_in(client):
    response = signup(client)

    assert response.status_code == 201
    assert response.json()["email"] == EMAIL
    assert client.get("/auth/me").json()["email"] == EMAIL


def test_session_cookie_is_protected(client):
    cookie = signup(client).headers["set-cookie"].lower()

    assert "httponly" in cookie
    assert "samesite=lax" in cookie


def test_password_is_stored_hashed(client):
    signup(client)

    with Session(engine) as session:
        stored = session.scalar(select(User.password_hash))
    assert stored.startswith("$argon2id$")
    assert PASSWORD not in stored


def test_email_can_only_be_used_once(client):
    signup(client)

    response = signup(client, email="SARA@Example.com")

    assert response.status_code == 409


def test_emails_that_differ_by_an_accent_are_different_accounts(client):
    assert signup(client, email="jose@example.com").status_code == 201
    assert signup(client, email="josé@example.com").status_code == 201


@pytest.mark.parametrize(("email", "password"), [("not-an-email", PASSWORD), (EMAIL, "too short")])
def test_signup_refuses_bad_input(client, email, password):
    assert signup(client, email, password).status_code == 422


def test_login_and_logout(client):
    signup(client)

    assert client.post("/auth/logout").status_code == 204
    assert client.get("/auth/me").status_code == 401
    assert login(client).status_code == 200
    assert client.get("/auth/me").status_code == 200


def test_wrong_password_and_unknown_email_look_the_same(client):
    signup(client)

    wrong_password = login(client, password="wrong password")
    unknown_email = login(client, email="nobody@example.com")

    assert wrong_password.status_code == unknown_email.status_code == 401
    assert wrong_password.json() == unknown_email.json()


def test_too_many_wrong_passwords_block_only_that_email(client):
    signup(client)
    signup(client, email="omar@example.com")
    for _ in range(settings.max_failed_logins):
        assert login(client, password="wrong password").status_code == 401

    assert login(client).status_code == 429
    assert login(client, email="omar@example.com").status_code == 200


def test_block_ends_after_the_waiting_time(client):
    signup(client)
    for _ in range(settings.max_failed_logins):
        login(client, password="wrong password")
    with Session(engine) as session:
        old = utc_now() - timedelta(minutes=settings.failed_login_window_minutes + 1)
        session.execute(update(FailedLogin).values(created_at=old))
        session.commit()

    assert login(client).status_code == 200


def test_fake_and_expired_cookies_are_refused(client):
    user_id = str(signup(client).json()["id"])
    client.cookies.clear()
    now = utc_now()
    fake = jwt.encode({"sub": user_id, "exp": now + timedelta(days=1)}, "x" * 32)
    expired = jwt.encode({"sub": user_id, "exp": now - timedelta(days=1)}, settings.secret_key)

    for token in ("nonsense", fake, expired):
        response = client.get("/auth/me", headers={"Cookie": f"{COOKIE_NAME}={token}"})
        assert response.status_code == 401


def test_delete_account_needs_the_right_password(client):
    signup(client)

    response = client.post("/auth/delete-account", json={"password": "wrong password"})

    assert response.status_code == 403
    assert client.get("/auth/me").status_code == 200


def test_delete_account_needs_login(client):
    response = client.post("/auth/delete-account", json={"password": PASSWORD})

    assert response.status_code == 401


def test_deleted_account_is_gone_and_its_old_cookie_stops_working(client):
    signup(client)
    signup(client, email="omar@example.com")
    login(client)
    old_cookie = client.cookies[COOKIE_NAME]

    response = client.post("/auth/delete-account", json={"password": PASSWORD})

    assert response.status_code == 204
    headers = {"Cookie": f"{COOKIE_NAME}={old_cookie}"}
    assert client.get("/auth/me", headers=headers).status_code == 401
    assert login(client).status_code == 401
    assert login(client, email="omar@example.com").status_code == 200
