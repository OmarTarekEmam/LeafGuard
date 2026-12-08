from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, Field


class AnalyzeRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    field_id: str | None = Field(default=None)
    field_name: str = Field(default="Selected Field")
    geometry: dict[str, Any]
    crop_type: str = Field(default="potato")
    planting_date: str
    model_mode: Literal["spectral_indices", "ralstonia_ml"] = Field(
        default="spectral_indices"
    )