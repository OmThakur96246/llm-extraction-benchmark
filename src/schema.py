from pydantic import BaseModel, ConfigDict


class JobPost(BaseModel):
    """No field has a default: a model must write null, not leave the key out."""

    model_config = ConfigDict(extra="forbid")

    role: str | None
    company: str | None
    location: str | None
    skills: list[str] | None
    min_experience_years: float | None
    salary: str | None
