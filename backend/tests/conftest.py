import os
from pathlib import Path

# Must run before the app is imported: tests delete data, so they never use the real database.
os.environ["DB_NAME"] = "examforge_test"

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app.database import Base, engine
from app.main import app


@pytest.fixture(scope="session")
def alembic_config() -> Config:
    return Config(str(Path(__file__).parents[1] / "alembic.ini"))


@pytest.fixture(scope="session", autouse=True)
def database(alembic_config):
    """Build the test tables from zero with the real migrations."""
    assert engine.url.database == "examforge_test"
    try:
        engine.connect().close()
    except OperationalError as error:
        pytest.exit(
            f"Can't open the test database: {error.orig}\nTo create it, run: "
            "docker compose exec db bash /docker-entrypoint-initdb.d/create-test-database.sh",
            returncode=1,
        )
    command.downgrade(alembic_config, "base")
    command.upgrade(alembic_config, "head")


@pytest.fixture(autouse=True)
def empty_tables(database):
    with engine.begin() as connection:
        for table in reversed(Base.metadata.sorted_tables):
            connection.execute(table.delete())


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)
