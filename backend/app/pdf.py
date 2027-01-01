from pathlib import Path
from threading import Lock

import pypdfium2 as pdfium
import pypdfium2.raw as pdfium_c

from app.config import settings

# A page with fewer characters than this is probably an image, such as a scan.
MIN_PAGE_CHARACTERS = 20

# PDFium, the library behind pypdfium2, can't be used by two threads at once.
_pdfium_lock = Lock()


class PdfRefused(Exception):
    """The file can't be used. The message is shown to the user."""


def check_pdf(path: Path) -> int:
    """Return the number of pages, or raise PdfRefused if we can't use this file."""
    with path.open("rb") as file:
        if b"%PDF-" not in file.read(1024):
            raise PdfRefused("This file is not a PDF.")
    with _pdfium_lock:
        try:
            pdf = pdfium.PdfDocument(path)
        except pdfium.PdfiumError as error:
            if error.err_code == pdfium_c.FPDF_ERR_PASSWORD:
                raise PdfRefused(
                    "This PDF needs a password. Please remove the password and try again."
                ) from error
            raise PdfRefused("This PDF is damaged and can't be opened.") from error
        try:
            return _check_pages(pdf)
        except pdfium.PdfiumError as error:
            raise PdfRefused("This PDF is damaged and can't be read.") from error
        finally:
            pdf.close()


def _check_pages(pdf: pdfium.PdfDocument) -> int:
    page_count = len(pdf)
    if page_count == 0:
        raise PdfRefused("This PDF has no pages.")
    if page_count > settings.max_pdf_pages:
        raise PdfRefused(
            f"This PDF has {page_count} pages. The limit is {settings.max_pdf_pages} pages."
        )
    pages_without_text = sum(not _has_text(pdf, number) for number in range(page_count))
    if pages_without_text * 2 > page_count:
        raise PdfRefused(
            "This PDF looks scanned: most of its pages have no readable text. "
            "Please upload a PDF with text you can select."
        )
    return page_count


def _has_text(pdf: pdfium.PdfDocument, number: int) -> bool:
    page = pdf[number]
    try:
        text_page = page.get_textpage()
        try:
            text = text_page.get_text_bounded()
        finally:
            text_page.close()
    finally:
        page.close()
    return len("".join(text.split())) >= MIN_PAGE_CHARACTERS
