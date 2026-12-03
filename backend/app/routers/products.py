from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..core.db import get_db
from ..models import Product
from ..schemas import ProductOut

router = APIRouter(prefix="/products", tags=["products"])


@router.get("", response_model=list[ProductOut])
def list_products(q: str = "", section: str | None = None, db: Session = Depends(get_db)):
    stmt = select(Product).order_by(Product.name)
    if q:
        stmt = stmt.where(Product.name.ilike(f"%{q[:50]}%"))
    if section:
        stmt = stmt.where(Product.section == section)
    return db.scalars(stmt).all()
