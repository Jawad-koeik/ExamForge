from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase

from app.config import settings

# pool_pre_ping replaces connections that MySQL has closed.
engine = create_engine(
    settings.database_url,
    pool_pre_ping=True,
    connect_args={"connect_timeout": 5},
)


class Base(DeclarativeBase):
    """Parent class of every database table."""
