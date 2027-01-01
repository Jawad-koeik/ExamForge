import pytest

from app.config import settings
from app.pdf import PdfRefused, check_pdf
from tests.pdf_files import PAGE_TEXT, make_pdf


def check(tmp_path, content: bytes) -> int:
    path = tmp_path / "file.pdf"
    path.write_bytes(content)
    return check_pdf(path)


def test_pages_are_counted(tmp_path):
    assert check(tmp_path, make_pdf([PAGE_TEXT] * 3)) == 3


def test_a_few_pages_without_text_are_fine(tmp_path):
    assert check(tmp_path, make_pdf([PAGE_TEXT, ""])) == 2


def test_the_longest_allowed_pdf_is_accepted(tmp_path):
    assert check(tmp_path, make_pdf([PAGE_TEXT] * settings.max_pdf_pages)) == settings.max_pdf_pages


@pytest.mark.parametrize(
    ("content", "message"),
    [
        (b"", "not a PDF"),
        (b"just some text", "not a PDF"),
        (b"%PDF-1.4\nnothing useful", "damaged"),
        (make_pdf([PAGE_TEXT], password=True), "password"),
        (make_pdf([PAGE_TEXT, "", ""]), "scanned"),
        (make_pdf([PAGE_TEXT] * (settings.max_pdf_pages + 1)), "301 pages"),
    ],
    ids=["empty", "text", "damaged", "password", "scanned", "too-long"],
)
def test_unusable_files_are_refused_with_a_clear_message(tmp_path, content, message):
    with pytest.raises(PdfRefused, match=message):
        check(tmp_path, content)
