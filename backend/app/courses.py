import shutil
from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.auth import CurrentUser
from app.config import settings
from app.database import SessionDep
from app.limits import too_large
from app.models import Course, Document
from app.pdf import PdfRefused, check_pdf
from app.schemas import CourseData, CourseResponse, DocumentResponse
from app.storage import delete_pdf_files, lock_stored_names, pdf_path

router = APIRouter(tags=["courses"])


def course_not_found() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, "Course not found.")


def get_own_course(course_id: int, user: CurrentUser, session: SessionDep) -> Course:
    """Another user's course gives the same answer as a course that doesn't exist."""
    course = session.scalar(
        select(Course).where(Course.id == course_id, Course.owner_id == user.id)
    )
    if course is None:
        raise course_not_found()
    return course


def get_own_document(document_id: int, user: CurrentUser, session: SessionDep) -> Document:
    document = session.scalar(
        select(Document)
        .join(Course, Course.id == Document.course_id)
        .where(Document.id == document_id, Course.owner_id == user.id)
    )
    if document is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "PDF not found.")
    return document


OwnCourse = Annotated[Course, Depends(get_own_course)]
OwnDocument = Annotated[Document, Depends(get_own_document)]


@router.get("/courses")
def list_courses(user: CurrentUser, session: SessionDep) -> list[CourseResponse]:
    courses = session.scalars(
        select(Course).where(Course.owner_id == user.id).order_by(Course.name, Course.id)
    )
    return [CourseResponse.model_validate(course) for course in courses]


@router.post("/courses", status_code=status.HTTP_201_CREATED)
def create_course(data: CourseData, user: CurrentUser, session: SessionDep) -> CourseResponse:
    course = Course(owner_id=user.id, **data.model_dump())
    session.add(course)
    session.commit()
    return CourseResponse.model_validate(course)


@router.get("/courses/{course_id}")
def get_course(course: OwnCourse) -> CourseResponse:
    return CourseResponse.model_validate(course)


@router.put("/courses/{course_id}")
def edit_course(data: CourseData, course: OwnCourse, session: SessionDep) -> CourseResponse:
    for field, value in data.model_dump().items():
        setattr(course, field, value)
    session.commit()
    return CourseResponse.model_validate(course)


@router.delete("/courses/{course_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_course(course: OwnCourse, session: SessionDep) -> None:
    stored_names = lock_stored_names(session, [course.id])
    session.delete(course)
    session.commit()
    delete_pdf_files(stored_names)


@router.get("/courses/{course_id}/documents")
def list_documents(course: OwnCourse, session: SessionDep) -> list[DocumentResponse]:
    documents = session.scalars(
        select(Document).where(Document.course_id == course.id).order_by(Document.id)
    )
    return [DocumentResponse.model_validate(document) for document in documents]


@router.post("/courses/{course_id}/documents", status_code=status.HTTP_201_CREATED)
def upload_document(file: UploadFile, course: OwnCourse, session: SessionDep) -> DocumentResponse:
    if file.size is None or file.size > settings.max_pdf_bytes:
        raise too_large()

    course_id = course.id
    # Checking a long PDF takes a while, so don't keep a database connection busy.
    session.rollback()

    stored_name = f"{uuid4()}.pdf"
    path = pdf_path(stored_name)
    path.parent.mkdir(parents=True, exist_ok=True)
    try:
        with path.open("wb") as target:
            shutil.copyfileobj(file.file, target)
        document = Document(
            course_id=course_id,
            file_name=clean_file_name(file.filename),
            stored_name=stored_name,
            page_count=check_pdf(path),
        )
        session.add(document)
        session.commit()
    except PdfRefused as error:
        delete_pdf_files([stored_name])
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(error)) from error
    except IntegrityError as error:
        # The course was deleted during the upload.
        delete_pdf_files([stored_name])
        raise course_not_found() from error
    except BaseException:
        delete_pdf_files([stored_name])
        raise
    return DocumentResponse.model_validate(document)


def clean_file_name(name: str | None) -> str:
    """Keep only a readable name. It is shown to the user, never used as a path."""
    last_part = (name or "").replace("\\", "/").rsplit("/", 1)[-1]
    readable = "".join(character for character in last_part if character.isprintable()).strip()
    return readable[-255:] or "document.pdf"


@router.get("/documents/{document_id}/file")
def open_document(document: OwnDocument) -> FileResponse:
    path = pdf_path(document.stored_name)
    if not path.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "The file of this PDF is missing.")
    return FileResponse(
        path,
        media_type="application/pdf",
        filename=document.file_name,
        content_disposition_type="inline",
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )


@router.delete("/documents/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(document: OwnDocument, session: SessionDep) -> None:
    stored_name = document.stored_name
    session.delete(document)
    session.commit()
    delete_pdf_files([stored_name])
