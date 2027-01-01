from starlette.exceptions import HTTPException
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.config import settings

# Room for the text that the browser adds around an uploaded file.
EXTRA_BYTES = 1024 * 1024


def too_large() -> HTTPException:
    return HTTPException(413, f"This file is too big. The limit is {settings.max_pdf_mb} MB.")


class RequestSizeLimit:
    """Stop reading a request that is too big, so it can't fill the disk."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        received = 0

        async def limited_receive() -> Message:
            nonlocal received
            message = await receive()
            received += len(message.get("body", b""))
            if received > settings.max_pdf_bytes + EXTRA_BYTES:
                raise too_large()
            return message

        await self.app(scope, limited_receive, send)
