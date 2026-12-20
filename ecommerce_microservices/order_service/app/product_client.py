import httpx
from typing import Optional

from app.config import settings


async def product_request(
    method: str, path: str, *, json: Optional[dict] = None
) -> httpx.Response:
    async with httpx.AsyncClient(
        base_url=settings.product_service_url, timeout=5.0
    ) as client:
        return await client.request(method, path, json=json)
