"""Text extraction for PDF, DOCX, PPTX and TXT.

Each parser returns a list of Blocks. A block is one paragraph (or line group)
with the page/slide it came from and whether it looks like a heading.
Keeping the page number on every block is what lets answers cite "Page 4"."""

import io
import itertools
import re
import statistics
from dataclasses import dataclass
from typing import NamedTuple


@dataclass
class Block:
    text: str
    page: int | None = None
    is_heading: bool = False


class ExtractionError(ValueError):
    """Message is safe to show to the student."""


def extract_blocks(
    data: bytes, ext: str, max_pdf_pages: int = 500
) -> tuple[list[Block], int | None]:
    """Return (blocks, page_count)."""
    if ext == "pdf":
        return _pdf(data, max_pdf_pages)
    if ext == "docx":
        return _docx(data), None
    if ext == "pptx":
        return _pptx(data)
    if ext == "txt":
        return _txt(data), None
    raise ExtractionError("Unsupported file type.")


def extract_lines(data: bytes, ext: str) -> str:
    """Text with the original line breaks. Resumes need this: in a PDF a whole resume can be one
    paragraph block, and joining its lines would hide headings such as "Skills" or "Projects"."""
    if ext != "pdf":
        return "\n".join(b.text for b in extract_blocks(data, ext)[0])
    import pymupdf as fitz

    with fitz.open(stream=data, filetype="pdf") as doc:
        return "\n".join(
            _clean(line) for page in doc for line in page.get_text("text").splitlines()
        )


CONTROL_CHARS = re.compile(
    r"[\x00-\x08\x0b\x0e-\x1f\x7f\ud800-\udfff]"
)  # some PDFs contain these; databases reject them


def _clean(text: str) -> str:
    text = CONTROL_CHARS.sub("", text)
    text = text.replace("­", "").replace("\x0c", " ")
    text = re.sub(r"[ \t ]+", " ", text)
    return text.strip()


# ---------------- PDF ----------------


class _Line(NamedTuple):
    """One line of a PDF page, with what we need to recognise headings."""

    page: int
    text: str
    size: float
    bold: bool
    paragraph: tuple  # lines with the same value belong together


def _pdf(data: bytes, max_pages: int):
    import pymupdf as fitz

    with fitz.open(stream=data, filetype="pdf") as doc:
        page_count = doc.page_count
        if page_count > max_pages:
            raise ExtractionError(f"PDFs with more than {max_pages} pages are not supported.")
        lines = [
            line for number, page in enumerate(doc, start=1) for line in _pdf_lines(page, number)
        ]
    if not lines:
        raise ExtractionError(
            "No text was found. This looks like a scanned (image-only) PDF. "
            "OCR support is planned; for now please upload a PDF with selectable text."
        )
    return _pdf_blocks(lines), page_count


def _pdf_lines(page, page_number):
    for index, block in enumerate(page.get_text("dict").get("blocks", [])):
        if block.get("type") != 0:  # 0 = text, 1 = image
            continue
        for line in block.get("lines", []):
            spans = [span for span in line.get("spans", []) if span.get("text", "").strip()]
            if spans:
                yield _Line(
                    page=page_number,
                    text=_clean("".join(span["text"] for span in spans)),
                    size=max(span["size"] for span in spans),
                    bold=all(span.get("flags", 0) & 16 for span in spans),
                    paragraph=(page_number, index),
                )


def _pdf_blocks(lines):
    """Join lines of the same paragraph. Big or bold short lines become headings."""
    body_size = statistics.median(line.size for line in lines)
    blocks: list[Block] = []
    paragraphs = itertools.groupby(
        lines, key=lambda line: (line.paragraph, _is_pdf_heading(line, body_size))
    )
    for (_paragraph, is_heading), group in paragraphs:
        group = list(group)
        if is_heading:
            blocks += [Block(line.text, line.page, True) for line in group]
        else:
            blocks.append(Block(_join_lines([line.text for line in group]), group[0].page))
    return blocks


def _is_pdf_heading(line, body_size):
    is_short = len(line.text) <= 90 and len(line.text.split()) <= 12
    stands_out = line.size >= body_size * 1.18 or (line.bold and line.size >= body_size)
    return is_short and not line.text.endswith(".") and stands_out


def _join_lines(lines: list[str]) -> str:
    out = ""
    for line in lines:
        if out.endswith("-") and line[:1].islower():
            out = out[:-1] + line  # re-join hyphenated words
        else:
            out = f"{out} {line}" if out else line
    return out


# ---------------- DOCX ----------------
def _docx(data: bytes):
    import docx

    try:
        document = docx.Document(io.BytesIO(data))
    except Exception as exc:
        raise ExtractionError("This DOCX file could not be read.") from exc
    blocks = []
    for para in document.paragraphs:
        text = _clean(para.text)
        if not text:
            continue
        style = (para.style.name if para.style is not None else "") or ""
        heading = style.lower().startswith(("heading", "title"))
        blocks.append(Block(text, None, heading))
    for table in document.tables:
        for row in table.rows:
            cells = []
            for cell in row.cells:
                cell_text = _clean(cell.text)
                if cell_text and cell_text not in cells:
                    cells.append(cell_text)
            if cells:
                blocks.append(Block(" | ".join(cells)))
    return blocks


# ---------------- PPTX ----------------


def _pptx(data: bytes):
    from pptx import Presentation

    try:
        presentation = Presentation(io.BytesIO(data))
    except Exception as exc:
        raise ExtractionError("This PPTX file could not be read.") from exc
    blocks = []
    slide_count = 0
    for number, slide in enumerate(presentation.slides, start=1):
        slide_count = number
        blocks += _slide_blocks(slide, number)
    return blocks, slide_count


def _slide_blocks(slide, number):
    """Title first, then the text and tables of every shape, then the speaker notes."""
    blocks = []
    title_shape = slide.shapes.title
    if title_shape is not None and title_shape.has_text_frame:
        blocks.append(Block(_clean(title_shape.text_frame.text), number, True))

    for shape in slide.shapes:
        if shape is title_shape:
            continue
        if getattr(shape, "has_text_frame", False) and shape.has_text_frame:
            for paragraph in shape.text_frame.paragraphs:
                text = "".join(run.text for run in paragraph.runs)
                blocks.append(Block(_clean(text), number))
        if getattr(shape, "has_table", False) and shape.has_table:
            for row in shape.table.rows:
                cells = [_clean(cell.text) for cell in row.cells]
                blocks.append(Block(" | ".join(cell for cell in cells if cell), number))

    if slide.has_notes_slide:
        blocks.append(Block(_clean(slide.notes_slide.notes_text_frame.text), number))
    return [block for block in blocks if block.text]


# ---------------- TXT ----------------
NUMBERED_HEADING = re.compile(r"^(\d+(\.\d+)*|unit|chapter)\b", re.I)
SMALL_WORDS = {"a", "an", "and", "of", "the", "to", "in", "on", "for", "with", "or", "vs", "by"}


def _title_like(line: str) -> bool:
    words = [w for w in re.findall(r"[A-Za-z][\w'-]*", line)]
    big = [w for w in words if w.lower() not in SMALL_WORDS]
    return bool(big) and (line.isupper() or all(w[0].isupper() for w in big))


def _txt(data: bytes):
    blocks = []
    for paragraph in re.split(r"\n\s*\n", data.decode("utf-8-sig")):
        raw_lines = paragraph.splitlines()
        lines = [text for text in map(_clean, raw_lines) if text]
        if not lines:
            continue

        markdown_heading = lines[0].startswith("#")
        if markdown_heading or _starts_with_heading(lines):
            blocks.append(Block(lines[0].lstrip("#").strip(), None, True))
            lines = lines[1:]
            if not lines:
                continue

        alone = len(raw_lines) == 1 and len(lines[0]) <= 60
        if alone and not markdown_heading and _title_like(lines[0]):
            blocks.append(Block(lines[0], None, True))
        else:
            blocks.append(Block(" ".join(lines)))
    return blocks


def _starts_with_heading(lines):
    """True if the first line of a longer paragraph looks like a title or "2.1 ..."."""
    first = lines[0]
    if len(lines) < 2 or len(first) > 70 or first.endswith((".", ":", ",")):
        return False
    return _title_like(first) or bool(NUMBERED_HEADING.match(first))
