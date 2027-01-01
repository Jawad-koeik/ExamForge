from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field, StringConstraints

LowercaseEmail = Annotated[EmailStr, AfterValidator(str.lower)]


class SignupRequest(BaseModel):
    email: LowercaseEmail
    password: str = Field(min_length=10, max_length=128)


class LoginRequest(BaseModel):
    email: LowercaseEmail
    password: str = Field(max_length=128)


class DeleteAccountRequest(BaseModel):
    password: str = Field(max_length=128)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str


class CourseData(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
    subject: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    level: Literal["school", "university"]
    language: Literal["english", "french"]


class CourseResponse(CourseData):
    model_config = ConfigDict(from_attributes=True)

    id: int


class DocumentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    file_name: str
    page_count: int
