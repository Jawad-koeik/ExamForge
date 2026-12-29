from pydantic import Field
from pydantic_settings import BaseSettings
from sqlalchemy import URL


class Settings(BaseSettings):
    """Settings read from environment variables, which Docker Compose fills from .env."""

    db_host: str
    db_port: int = 3306
    db_name: str
    db_user: str
    db_password: str

    # Signs the login cookie. Anyone who knows it can log in as any user.
    secret_key: str = Field(min_length=32)
    session_days: int = 7
    # Must be true online, so the cookie is only sent over HTTPS.
    cookie_secure: bool = False

    max_failed_logins: int = 10
    failed_login_window_minutes: int = 15

    @property
    def database_url(self) -> URL:
        return URL.create(
            "mysql+pymysql",
            username=self.db_user,
            password=self.db_password,
            host=self.db_host,
            port=self.db_port,
            database=self.db_name,
            query={"charset": "utf8mb4"},
        )


settings = Settings()
