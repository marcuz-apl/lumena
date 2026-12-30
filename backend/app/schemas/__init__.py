from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class CamelModel(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)


class HealthResponse(CamelModel):
    status: str = "ok"
    brandName: str
    version: str
    dbDialect: str
    maxGuestUploadMb: int
    maxUserUploadMb: int


class TemplateOut(CamelModel):
    id: int
    slug: str
    name: str
    category: str
    description: str
    supportsAnimation: bool
    variants: list[dict[str, Any]]
    defaultConfig: dict[str, Any]
    enabled: bool
    sortOrder: int


class DatasetOut(CamelModel):
    id: str
    slug: str | None
    title: str
    description: str | None
    sourceName: str | None
    sourceUrl: str | None
    fileFormat: str
    byteSize: int
    rowCount: int
    columnSummary: list[dict[str, Any]]
    visibility: str


class VisualizationOut(CamelModel):
    id: str
    slug: str
    title: str
    subtitle: str | None
    templateSlug: str
    datasetId: str
    columnMapping: dict[str, Any]
    config: dict[str, Any]
    thumbnailPath: str | None
    isCurated: bool
    isFeatured: bool
    viewCount: int
    visibility: str = "public"
    allowEmbed: bool = True
    forkedFromId: str | None = None
    ownerId: str | None = None
    createdAt: datetime
    updatedAt: datetime | None = None


class ForkedFromOut(CamelModel):
    id: str
    slug: str
    title: str


class VisualizationDetailOut(CamelModel):
    visualization: VisualizationOut
    dataset: DatasetOut
    template: TemplateOut
    forkedFrom: ForkedFromOut | None = None
    isOwner: bool = False


class VisualizationSummaryOut(CamelModel):
    id: str
    slug: str
    title: str
    subtitle: str | None
    templateSlug: str
    templateName: str
    category: str
    datasetId: str
    visibility: str
    allowEmbed: bool
    forkedFromId: str | None = None
    viewCount: int
    supportsAnimation: bool
    createdAt: datetime
    updatedAt: datetime


class VisualizationCreateRequest(CamelModel):
    title: str = Field(min_length=1, max_length=200)
    subtitle: str | None = Field(default=None, max_length=300)
    templateSlug: str = Field(min_length=1, max_length=64)
    datasetId: str = Field(min_length=1, max_length=36)
    columnMapping: dict[str, Any] = Field(default_factory=dict)
    config: dict[str, Any] = Field(default_factory=dict)
    visibility: Literal["private", "unlisted", "public"] = "private"
    allowEmbed: bool = True


class VisualizationUpdateRequest(CamelModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    subtitle: str | None = Field(default=None, max_length=300)
    templateSlug: str | None = Field(default=None, min_length=1, max_length=64)
    datasetId: str | None = Field(default=None, min_length=1, max_length=36)
    columnMapping: dict[str, Any] | None = None
    config: dict[str, Any] | None = None
    visibility: Literal["private", "unlisted", "public"] | None = None
    allowEmbed: bool | None = None


class ShowcaseSummaryOut(CamelModel):
    id: str
    slug: str
    title: str
    subtitle: str | None
    templateSlug: str
    templateName: str
    category: str
    datasetId: str
    sourceName: str | None
    isFeatured: bool
    viewCount: int
    supportsAnimation: bool


class ShowcaseDetailOut(CamelModel):
    visualization: VisualizationOut
    dataset: DatasetOut
    template: TemplateOut


class DataTableOut(CamelModel):
    columns: list[dict[str, Any]]
    rows: list[dict[str, Any]]
    detectedShape: Literal["long", "wide"]


class VisitEventIn(CamelModel):
    eventType: Literal["page_view", "showcase_view", "studio_open", "export_completed"]
    path: str = Field(min_length=1, max_length=300)
    vizSlug: str | None = Field(default=None, max_length=120)
    templateSlug: str | None = Field(default=None, max_length=64)
    referrer: str | None = Field(default=None, max_length=500)


class VisitEventOut(CamelModel):
    id: int
    eventType: str
    recorded: bool = True


class RegisterRequest(CamelModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=8, max_length=128)
    displayName: str = Field(min_length=1, max_length=120)


class LoginRequest(CamelModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=128)


class UserOut(CamelModel):
    id: str
    email: str
    displayName: str
    role: str
    storageUsedBytes: int
    createdAt: datetime


class QuotaSummaryOut(CamelModel):
    maxFileBytes: int
    storageUsedBytes: int
    maxStorageBytes: int
    visualizationsUsed: int
    maxVisualizations: int
    storiesUsed: int
    maxStories: int


class AuthResponse(CamelModel):
    user: UserOut
    quota: QuotaSummaryOut


class UserDatasetOut(DatasetOut):
    referenceCount: int
    createdAt: datetime


class DatasetUploadResponse(CamelModel):
    dataset: UserDatasetOut
    table: DataTableOut
    quota: QuotaSummaryOut


class StoryCreateRequest(CamelModel):
    title: str = Field(min_length=1, max_length=200)
    description: str | None = None
    visibility: Literal["private", "unlisted", "public"] = "private"
    allowEmbed: bool = True


class StoryUpdateRequest(CamelModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    visibility: Literal["private", "unlisted", "public"] | None = None
    allowEmbed: bool | None = None


class StorySlideInput(CamelModel):
    visualizationId: str = Field(min_length=1, max_length=36)
    headline: str = Field(min_length=1, max_length=200)
    caption: str | None = None
    timelineT: float = 1.0
    autoplay: bool = False
    configOverrides: dict[str, Any] = Field(default_factory=dict)


class StorySlidesReplaceRequest(CamelModel):
    slides: list[StorySlideInput]


class StorySummaryOut(CamelModel):
    id: str
    slug: str
    title: str
    description: str | None
    visibility: str
    allowEmbed: bool
    ownerId: str
    viewCount: int
    slideCount: int
    createdAt: datetime
    updatedAt: datetime


class StorySlideOut(CamelModel):
    id: str
    sortOrder: int
    visualizationId: str
    headline: str
    caption: str | None
    timelineT: float
    autoplay: bool
    configOverrides: dict[str, Any]
    inaccessible: bool = False
    visualization: VisualizationDetailOut | None = None


class StoryDetailOut(CamelModel):
    id: str
    slug: str
    title: str
    description: str | None
    visibility: str
    allowEmbed: bool
    ownerId: str
    viewCount: int
    isOwner: bool = False
    createdAt: datetime
    updatedAt: datetime
    slides: list[StorySlideOut]
