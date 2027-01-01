import logging

from fastapi import FastAPI, Response, status
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.auth import router as auth_router
from app.courses import router as courses_router
from app.database import engine
from app.limits import RequestSizeLimit

logger = logging.getLogger("uvicorn.error")

app = FastAPI(title="ExamForge API")
app.add_middleware(RequestSizeLimit)
app.include_router(auth_router)
app.include_router(courses_router)


@app.get("/health")
def health(response: Response) -> dict[str, str]:
    """Say whether the backend is running and can reach the database."""
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except SQLAlchemyError as error:
        logger.warning("Database check failed: %s", error)
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return {"backend": "ok", "database": "unavailable"}
    return {"backend": "ok", "database": "ok"}
