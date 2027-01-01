"""Where the uploaded PDF files are kept, and how they are deleted."""

import logging
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import Course, Document

logger = logging.getLogger("uvicorn.error")


def lock_stored_names(session: Session, course_ids: list[int]) -> list[str]:
    """List the PDF files of these courses, for deletion.

    Locking the courses first makes an upload that is finishing right now wait,
    so its file can't be left behind.
    """
    session.execute(select(Course.id).where(Course.id.in_(course_ids)).with_for_update())
    return list(
        session.scalars(
            select(Document.stored_name).where(Document.course_id.in_(course_ids)).with_for_update()
        )
    )


def pdf_path(stored_name: str) -> Path:
    return settings.upload_dir / stored_name


def delete_pdf_files(stored_names: list[str]) -> None:
    """Delete files whose database rows are already gone."""
    for stored_name in stored_names:
        try:
            pdf_path(stored_name).unlink(missing_ok=True)
        except OSError as error:
            logger.error("Could not delete the PDF file %s: %s", stored_name, error)
