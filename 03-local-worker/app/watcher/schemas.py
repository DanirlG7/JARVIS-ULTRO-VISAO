"""Schemas Pydantic estritos para o pacote watcher."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class ParsedJobPosting(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, frozen=True)

    title: str = Field(min_length=1, max_length=300)
    company: str | None = Field(default=None, max_length=160)
    location: str | None = Field(default=None, max_length=160)
    url: str | None = None
    canonical_url: str | None = None
    description_text: str = Field(default="", max_length=32000)
    source: Literal["gmail", "html", "jsonld", "ocr", "manual"]
    content_hash: str = Field(pattern=r"^[0-9a-f]{64}$")
    emails: list[str] = Field(default_factory=list)
    links: list[str] = Field(default_factory=list)


class OcrResult(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, frozen=True)

    text: str = ""
    engine: Literal["tesseract", "none"] = "none"
    ok: bool = False
    reason: str | None = None
