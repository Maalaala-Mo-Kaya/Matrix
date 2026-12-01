from typing import Any, Literal

from pydantic import field_validator

from app.schemas.base import CamelModel, SnakeModel, UtcDateTime

Theme = Literal["system", "light", "dark"]
THEMES = ("system", "light", "dark")


class SessionOut(SnakeModel):
    authenticated: bool
    theme: Theme | None


class LoginIn(SnakeModel):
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
