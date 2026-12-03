from typing import Any, Literal

from pydantic import field_validator

from app.schemas.base import CamelModel, SnakeModel, UtcDateTime

Theme = Literal["system", "light", "dark"]
THEMES = ("system", "light", "dark")


class UserOut(SnakeModel):
    username: str
    display_name: str
    role: str
    permissions: list[str]


class SessionOut(SnakeModel):
    authenticated: bool
    theme: Theme | None
    user: UserOut | None = None


class LoginIn(SnakeModel):
    username: str
    password: str


class QuestionOut(SnakeModel):
    id: str
    text: str


class QuestionsOut(CamelModel):
    questions: list[QuestionOut]
    locked_until: UtcDateTime | None


class QuestionsSavedOut(SnakeModel):
    ok: bool = True
    questions: list[QuestionOut]


class QuestionsIn(SnakeModel):
    # Items are checked by the service so the messages stay consistent.
    questions: list[Any] = []


class AnswerIn(SnakeModel):
    id: str
    answer: str


class VerifyIn(SnakeModel):
    username: str
    answers: list[AnswerIn]


class VerifyOut(CamelModel):
    ok: bool = True
    reset_token: str


class ResetIn(CamelModel):
    reset_token: str
    new_password: str


class ChangePasswordIn(SnakeModel):
    current_password: str
    new_password: str


class ProfileIn(SnakeModel):
    display_name: str

    @field_validator("display_name")
    @classmethod
    def _name(cls, value: str) -> str:
        value = " ".join(value.split())
        if not 1 <= len(value) <= 60:
            raise ValueError("must be 1 to 60 characters.")
        return value


class OkOut(SnakeModel):
    ok: bool = True


class ThemeIn(SnakeModel):
    theme: str

    @field_validator("theme")
    @classmethod
    def _known(cls, value: str) -> str:
        if value not in THEMES:
            raise ValueError('must be "system", "light" or "dark".')
        return value
