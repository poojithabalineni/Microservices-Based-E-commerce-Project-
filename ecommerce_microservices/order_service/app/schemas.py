from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class OrderCreate(BaseModel):
    customer_id: str = Field(min_length=1, max_length=200)
    product_id: str = Field(min_length=1, max_length=200)
    quantity: int = Field(gt=0)


class OrderResponse(BaseModel):
    order_id: str
    customer_id: str
    product_id: str
    product_name: str
    quantity: int
    total_price: float
    order_status: Literal["CONFIRMED", "CANCELLING", "CANCELLED"]
    created_at: datetime
    updated_at: datetime
