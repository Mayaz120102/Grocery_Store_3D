from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..core.db import get_db
from ..core.security import hash_password, limiter
from ..models import Member
from ..schemas import MemberIn, MemberOut

router = APIRouter(prefix="/members", tags=["members"])


def _out(m: Member) -> MemberOut:
    return MemberOut(username=m.username, first_name=m.full_name.split()[0], points=m.points)


@router.post("/register", response_model=MemberOut, status_code=201)
@limiter.limit("5/minute")
def register(request: Request, body: MemberIn, db: Session = Depends(get_db)):
    if db.scalar(select(Member).where(Member.username == body.username)):
        raise HTTPException(409, "Username is taken")
    m = Member(username=body.username, full_name=body.full_name, phone=body.phone,
               password_hash=hash_password(body.password))
    db.add(m)
    db.commit()
    return _out(m)


@router.get("/verify/{username}", response_model=MemberOut)
@limiter.limit("20/minute")
def verify(request: Request, username: str, db: Session = Depends(get_db)):
    """What the cashier does: confirm a member by username. Returns only first name + points."""
    m = db.scalar(select(Member).where(Member.username == username.lower()[:20]))
    if not m:
        raise HTTPException(404, "No member with that username")
    return _out(m)
