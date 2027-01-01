from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app
from tests.pdf_files import PAGE_TEXT, make_pdf

PASSWORD = "correct horse battery"
COURSE = {"name": "Biology 1", "subject": "Biology", "level": "school", "language": "english"}
PDF = make_pdf([PAGE_TEXT] * 2)


def new_user(email: str) -> TestClient:
    client = TestClient(app)
    response = client.post("/auth/signup", json={"email": email, "password": PASSWORD})
    assert response.status_code == 201
    return client


@pytest.fixture
def sara() -> TestClient:
    return new_user("sara@example.com")


@pytest.fixture
def omar() -> TestClient:
    return new_user("omar@example.com")


def add_course(client, **changes) -> int:
    response = client.post("/courses", json=COURSE | changes)
    assert response.status_code == 201
    return response.json()["id"]


def upload(client, course_id, content=PDF, name="chapter 1.pdf"):
    files = {"file": (name, content, "application/pdf")}
    return client.post(f"/courses/{course_id}/documents", files=files)


def saved_files() -> list[Path]:
    return list(settings.upload_dir.iterdir())


def test_create_list_and_edit_a_course(sara):
    course_id = add_course(sara, name="  Biology 1  ")
    assert sara.get("/courses").json() == [COURSE | {"id": course_id}]

    changed = {"name": "Chimie", "subject": "Chimie", "level": "university", "language": "french"}
    assert sara.put(f"/courses/{course_id}", json=changed).status_code == 200

    assert sara.get(f"/courses/{course_id}").json() == changed | {"id": course_id}


@pytest.mark.parametrize(
    "change", [{"name": "   "}, {"name": "x" * 201}, {"level": "other"}, {"language": "arabic"}]
)
def test_bad_course_details_are_refused(sara, change):
    assert sara.post("/courses", json=COURSE | change).status_code == 422


def test_upload_list_open_and_delete_a_pdf(sara):
    course_id = add_course(sara)

    response = upload(sara, course_id, name="Leçon 1.pdf")

    assert response.status_code == 201
    document = response.json()
    assert document == {"id": document["id"], "file_name": "Leçon 1.pdf", "page_count": 2}
    assert sara.get(f"/courses/{course_id}/documents").json() == [document]

    opened = sara.get(f"/documents/{document['id']}/file")
    assert opened.content == PDF
    assert opened.headers["content-type"] == "application/pdf"
    assert opened.headers["content-disposition"].startswith("inline")

    assert sara.delete(f"/documents/{document['id']}").status_code == 204
    assert sara.get(f"/courses/{course_id}/documents").json() == []
    assert saved_files() == []


def test_files_are_saved_under_random_names(sara):
    course_id = add_course(sara)

    first = upload(sara, course_id, name="../../secret.pdf")
    upload(sara, course_id, name="../../secret.pdf")

    assert first.json()["file_name"] == "secret.pdf"
    assert len(saved_files()) == 2
    assert all("secret" not in file.name for file in saved_files())


def test_a_refused_pdf_leaves_nothing_behind(sara):
    course_id = add_course(sara)

    response = upload(sara, course_id, content=b"just some text")

    assert response.status_code == 400
    assert response.json()["detail"] == "This file is not a PDF."
    assert sara.get(f"/courses/{course_id}/documents").json() == []
    assert saved_files() == []


@pytest.mark.parametrize("extra_megabytes", [0, 2], ids=["just-over", "far-over"])
def test_a_file_that_is_too_big_is_refused(sara, monkeypatch, extra_megabytes):
    course_id = add_course(sara)
    monkeypatch.setattr(settings, "max_pdf_mb", 1)
    size = (1 + extra_megabytes) * 1024 * 1024 + 1

    response = upload(sara, course_id, content=b"%PDF-" + b"x" * size)

    assert response.status_code == 413
    assert response.json()["detail"] == "This file is too big. The limit is 1 MB."
    assert saved_files() == []


def test_deleting_a_course_deletes_only_its_own_files(sara):
    first, second = add_course(sara), add_course(sara)
    upload(sara, first)
    kept = upload(sara, second).json()

    assert sara.delete(f"/courses/{first}").status_code == 204

    assert sara.get(f"/courses/{first}").status_code == 404
    assert len(saved_files()) == 1
    assert sara.get(f"/documents/{kept['id']}/file").content == PDF


def test_deleting_an_account_deletes_only_its_own_files(sara, omar):
    upload(sara, add_course(sara))
    kept = upload(omar, add_course(omar)).json()

    response = sara.post("/auth/delete-account", json={"password": PASSWORD})

    assert response.status_code == 204
    assert len(saved_files()) == 1
    assert omar.get(f"/documents/{kept['id']}/file").content == PDF


def test_another_users_content_looks_like_it_does_not_exist(sara, omar):
    course_id = add_course(sara)
    document_id = upload(sara, course_id).json()["id"]
    course, document = f"/courses/{course_id}", f"/documents/{document_id}"

    assert omar.get("/courses").json() == []
    answers = {
        "see course": (omar.get(course), omar.get("/courses/0")),
        "edit course": (omar.put(course, json=COURSE), omar.put("/courses/0", json=COURSE)),
        "delete course": (omar.delete(course), omar.delete("/courses/0")),
        "list PDFs": (omar.get(f"{course}/documents"), omar.get("/courses/0/documents")),
        "upload PDF": (upload(omar, course_id), upload(omar, 0)),
        "open PDF": (omar.get(f"{document}/file"), omar.get("/documents/0/file")),
        "delete PDF": (omar.delete(document), omar.delete("/documents/0")),
    }
    for action, (theirs, missing) in answers.items():
        assert theirs.status_code == missing.status_code == 404, action
        assert theirs.json() == missing.json(), action

    assert sara.get(course).json() == COURSE | {"id": course_id}
    assert sara.get(f"{document}/file").content == PDF
    assert len(saved_files()) == 1


def test_visitors_must_log_in(sara):
    course_id = add_course(sara)
    document_id = upload(sara, course_id).json()["id"]
    visitor = TestClient(app)

    assert visitor.get("/courses").status_code == 401
    assert visitor.post("/courses", json=COURSE).status_code == 401
    assert visitor.get(f"/courses/{course_id}").status_code == 401
    assert upload(visitor, course_id).status_code == 401
    assert visitor.get(f"/documents/{document_id}/file").status_code == 401
    assert visitor.delete(f"/documents/{document_id}").status_code == 401
    assert len(saved_files()) == 1
