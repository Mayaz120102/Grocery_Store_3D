from decimal import Decimal

import stripe
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..core.config import settings
from ..core.db import get_db
from ..core.security import limiter
from ..models import Member, Order, OrderItem, Product
from ..schemas import OrderIn, OrderOut
from .store import is_open

router = APIRouter(prefix="/orders", tags=["orders"])


@router.post("", response_model=OrderOut, status_code=201)
@limiter.limit("10/minute")
def create_order(request: Request, body: OrderIn, db: Session = Depends(get_db)):
    if not is_open():
        raise HTTPException(403, "The store is closed right now")
    member = None
    if body.member_username:
        member = db.scalar(select(Member).where(Member.username == body.member_username))
        if not member:
            raise HTTPException(404, "Member not found")
    ids = {i.product_id for i in body.items}
    products = {p.id: p for p in db.scalars(select(Product).where(Product.id.in_(ids)).with_for_update())}
    total, lines = Decimal(0), []
    for i in body.items:  # prices always come from the DB, never the client
        p = products.get(i.product_id)
        if not p:
            raise HTTPException(400, "Unknown product")
        if p.stock < i.qty:
            raise HTTPException(409, f"Only {p.stock} {p.name} left")
        p.stock -= i.qty
        total += p.price * i.qty
        lines.append(OrderItem(product_id=p.id, qty=i.qty, unit_price=p.price))
    order = Order(customer_name=body.customer_name, phone=body.phone, member_id=member.id if member else None,
                  total=total, payment_method=body.payment_method, items=lines)
    secret = None
    if body.payment_method == "stripe":
        if not settings.stripe_secret_key:
            raise HTTPException(400, "Card payments are not set up yet")
        stripe.api_key = settings.stripe_secret_key
        intent = stripe.PaymentIntent.create(amount=int(total * 100), currency=settings.currency)
        secret = intent.client_secret
    if member:
        member.points += int(total // 100)
    db.add(order)
    db.commit()
    return OrderOut(id=order.id, total=total, payment_method=order.payment_method,
                    payment_status=order.payment_status, client_secret=secret)
