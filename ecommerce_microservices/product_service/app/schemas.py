from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator


class ProductCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=2000)
    price: float = Field(gt=0, allow_inf_nan=False)
    quantity: int = Field(ge=0)
    category: str = Field(min_length=1, max_length=100)
    subcategory: Optional[str] = Field(default=None, max_length=100)
    brand: Optional[str] = Field(default=None, max_length=100)
    image_urls: list[str] = Field(default_factory=list, max_length=20)
    specifications: dict[str, str] = Field(default_factory=dict)
    rating: float = Field(default=0, ge=0, le=5)
    popularity: int = Field(default=0, ge=0)
    available: bool = True
    low_stock_threshold: int = Field(default=5, ge=0)


class ProductUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    description: Optional[str] = Field(default=None, max_length=2000)
    price: Optional[float] = Field(default=None, gt=0, allow_inf_nan=False)
    quantity: Optional[int] = Field(default=None, ge=0)
    category: Optional[str] = Field(default=None, min_length=1, max_length=100)
    subcategory: Optional[str] = Field(default=None, max_length=100)
    brand: Optional[str] = Field(default=None, max_length=100)
    image_urls: Optional[list[str]] = Field(default=None, max_length=20)
    specifications: Optional[dict[str, str]] = Field(default=None)
    rating: Optional[float] = Field(default=None, ge=0, le=5)
    popularity: Optional[int] = Field(default=None, ge=0)
    available: Optional[bool] = Field(default=None)
    low_stock_threshold: Optional[int] = Field(default=None, ge=0)

    @model_validator(mode="after")
    def reject_null_values(self) -> "ProductUpdate":
        if any(getattr(self, field) is None for field in self.model_fields_set):
            raise ValueError("Product fields cannot be null")
        return self


class StockUpdate(BaseModel):
    quantity: int = Field(ge=0)
    operation: Literal["set", "increment", "decrement"] = "set"

    @model_validator(mode="after")
    def require_positive_adjustment(self) -> "StockUpdate":
        if self.operation != "set" and self.quantity == 0:
            raise ValueError("quantity must be greater than zero for stock adjustments")
        return self


class ProductResponse(ProductCreate):
    product_id: str
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AvailabilityResponse(BaseModel):
    product_id: str
    available: bool
    quantity: int
