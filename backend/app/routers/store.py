from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter

from ..core.config import settings

router = APIRouter(prefix="/store", tags=["store"])


def is_open() -> bool:
    return settings.open_hour <= datetime.now(ZoneInfo(settings.timezone)).hour < settings.close_hour


@router.get("/status")
def status():
    return {"open": is_open(), "opens": settings.open_hour, "closes": settings.close_hour}


@router.get("/config")
def config():
    return {"lat": settings.store_lat, "lng": settings.store_lng}
