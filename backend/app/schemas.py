from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field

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
