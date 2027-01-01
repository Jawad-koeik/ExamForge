from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response, status
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import SessionDep
from app.models import Course, FailedLogin, User, utc_now
from app.schemas import DeleteAccountRequest, LoginRequest, SignupRequest, UserResponse
from app.security import (
    create_session_token,
    hash_password,
    read_session_token,
    verify_password,
)
from app.storage import delete_pdf_files, lock_stored_names

COOKIE_NAME = "examforge_session"

router = APIRouter(prefix="/auth", tags=["auth"])


def get_current_user(
    session: SessionDep,
    token: Annotated[str | None, Cookie(alias=COOKIE_NAME)] = None,
) -> User:
    user_id = read_session_token(token) if token else None
    user = session.get(User, user_id) if user_id is not None else None
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Please log in.")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def set_session_cookie(response: Response, user: User) -> None:
    response.set_cookie(
        COOKIE_NAME,
        create_session_token(user.id),
        max_age=int(timedelta(days=settings.session_days).total_seconds()),
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
    )


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(
        COOKIE_NAME, httponly=True, secure=settings.cookie_secure, samesite="lax"
    )


def check_password(session: Session, email: str, password: str) -> User | None:
    """Return the user if the password is right, and limit wrong attempts per email."""
    window_start = utc_now() - timedelta(minutes=settings.failed_login_window_minutes)
    failures = session.scalar(
        select(func.count())
        .select_from(FailedLogin)
        .where(FailedLogin.email == email, FailedLogin.created_at > window_start)
    )
    if failures >= settings.max_failed_logins:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Too many wrong passwords. Please try again in "
            f"{settings.failed_login_window_minutes} minutes.",
        )

    user = session.scalar(select(User).where(User.email == email))
    if verify_password(password, user.password_hash if user else None):
        session.execute(delete(FailedLogin).where(FailedLogin.email == email))
        session.commit()
        return user

    session.execute(delete(FailedLogin).where(FailedLogin.created_at <= window_start))
    session.add(FailedLogin(email=email))
    session.commit()
    return None


@router.post("/signup", status_code=status.HTTP_201_CREATED)
def signup(data: SignupRequest, response: Response, session: SessionDep) -> UserResponse:
    user = User(email=data.email, password_hash=hash_password(data.password))
    session.add(user)
    try:
        session.commit()
    except IntegrityError as error:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "An account with this email already exists."
        ) from error
    set_session_cookie(response, user)
    return UserResponse.model_validate(user)


@router.post("/login")
def login(data: LoginRequest, response: Response, session: SessionDep) -> UserResponse:
    user = check_password(session, data.email, data.password)
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Wrong email or password.")
    set_session_cookie(response, user)
    return UserResponse.model_validate(user)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(response: Response) -> None:
    clear_session_cookie(response)


@router.get("/me")
def me(user: CurrentUser) -> UserResponse:
    return UserResponse.model_validate(user)


@router.post("/delete-account", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(
    data: DeleteAccountRequest, user: CurrentUser, response: Response, session: SessionDep
) -> None:
    if check_password(session, user.email, data.password) is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Wrong password.")
    # Locking the account stops a new course from being added while we delete.
    session.execute(select(User.id).where(User.id == user.id).with_for_update())
    course_ids = list(
        session.scalars(select(Course.id).where(Course.owner_id == user.id).with_for_update())
    )
    stored_names = lock_stored_names(session, course_ids)
    session.delete(user)
    session.commit()
    delete_pdf_files(stored_names)
    clear_session_cookie(response)
