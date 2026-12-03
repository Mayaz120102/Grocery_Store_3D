from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    section: str
    price: Decimal
    unit: str
    stock: int
    emoji: str


class MemberIn(BaseModel):
    username: str = Field(pattern=r"^[a-z0-9_]{3,20}$")
    full_name: str = Field(min_length=2, max_length=80)
    phone: str = Field(pattern=r"^\+?[0-9]{7,15}$")
    password: str = Field(min_length=8, max_length=72)


class MemberOut(BaseModel):
    username: str
    first_name: str
    points: int


class ItemIn(BaseModel):
    product_id: int
    qty: int = Field(ge=1, le=20)


class OrderIn(BaseModel):
    customer_name: str = Field(min_length=2, max_length=80)
    phone: str = Field(pattern=r"^\+?[0-9]{7,15}$")
    member_username: str | None = Field(default=None, pattern=r"^[a-z0-9_]{3,20}$")
    payment_method: Literal["cash", "stripe"]
    items: list[ItemIn] = Field(min_length=1, max_length=50)


class OrderOut(BaseModel):
    id: int
    total: Decimal
    payment_method: str
    payment_status: str
    client_secret: str | None = None
