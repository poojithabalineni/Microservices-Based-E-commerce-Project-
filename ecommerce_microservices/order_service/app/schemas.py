from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field, model_validator


class OrderItemCreate(BaseModel):
    product_id: str = Field(min_length=1, max_length=200)
    quantity: int = Field(gt=0)


class OrderCreate(BaseModel):
    customer_id: str = Field(min_length=1, max_length=200)
    product_id: Optional[str] = Field(default=None, min_length=1, max_length=200)
    quantity: Optional[int] = Field(default=None, gt=0)
    items: Optional[list[OrderItemCreate]] = None

    @model_validator(mode="after")
    def require_legacy_or_items(self) -> "OrderCreate":
        if self.items:
            if self.product_id is not None or self.quantity is not None:
                raise ValueError("Use either items or the legacy product_id/quantity fields")
            return self
        if self.product_id is None or self.quantity is None:
            raise ValueError("Provide items or product_id and quantity")
        return self

class OrderItemResponse(BaseModel):
    product_id: str
    product_name: str
    quantity: int
    unit_price: float
    line_total: float


class OrderResponse(BaseModel):
    order_id: str
    customer_id: str
    product_id: Optional[str] = None
    product_name: Optional[str] = None
    quantity: Optional[int] = None
    items: list[OrderItemResponse] = Field(default_factory=list)
    total_price: float
    order_status: Literal[
        "PENDING",
        "PAYMENT_PENDING",
        "CONFIRMED",
        "PROCESSING",
        "PACKED",
        "SHIPPED",
        "OUT_FOR_DELIVERY",
        "DELIVERED",
        "CANCELLED",
        "FAILED",
        "CANCELLING",
    ]
    created_at: datetime
    updated_at: datetime
