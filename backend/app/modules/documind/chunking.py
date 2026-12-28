"""Split a document into overlapping chunks for search.

Rules:
- a chunk never crosses a page/slide boundary, so every chunk has ONE exact page reference;
- each chunk remembers the nearest heading above it (its section);
- about 900 characters per chunk, with the last sentence repeated at the start of the
  next chunk (overlap), so an idea split across two chunks is still found.
"""

from dataclasses import dataclass

from .parsers import Block
from .text_analysis import split_sentences

TARGET_CHARS = 900
MAX_CHARS = 1400


@dataclass
class Chunk:
    text: str
    page: int | None
    section: str | None


class _ChunkBuilder:
    """Collects text pieces and turns them into chunks."""

    def __init__(self):
        self.chunks: list[Chunk] = []
        self.pieces: list[str] = []
        self.page: int | None = None
        self.section: str | None = None

    @property
    def size(self):
        return sum(len(piece) for piece in self.pieces)

    def finish_chunk(self, keep_overlap=False):
        """Save the collected text as one chunk and start the next one."""
        text = " ".join(self.pieces).strip()
        if text:
            self.chunks.append(Chunk(text, self.page, self.section))
        self.pieces = _last_sentence(text) if keep_overlap else []

    def start_page(self, page):
        self.finish_chunk()
        self.page = page

    def add_heading(self, text):
        if self.size > 200:
            self.finish_chunk()
        else:
            self.pieces = []  # too short to be useful on its own
        self.section = text[:255]
        self.pieces.append(text + ".")

    def add_text(self, text):
        for piece in _split_long_text(text):
            if self.pieces and self.size + len(piece) > TARGET_CHARS:
                self.finish_chunk(keep_overlap=True)
            self.pieces.append(piece)


def _last_sentence(text):
    """The last sentence as a list (empty if there is none, or it is too long to repeat)."""
    last = split_sentences(text)[-1:]
    return last if last and len(last[0]) < 300 else []


def _split_long_text(text):
    """Very long paragraphs are split by sentences; other text stays in one piece."""
    if len(text) <= MAX_CHARS:
        return [text]
    pieces, current = [], ""
    for sentence in split_sentences(text) or [text]:
        if current and len(current) + len(sentence) > TARGET_CHARS:
            pieces.append(current)
            current = ""
        current = f"{current} {sentence}".strip()
    if current:
        pieces.append(current)
    return pieces


def build_chunks(blocks: list[Block]) -> list[Chunk]:
    builder = _ChunkBuilder()
    for block in blocks:
        if block.page != builder.page:
            builder.start_page(block.page)
        if block.is_heading:
            builder.add_heading(block.text)
        else:
            builder.add_text(block.text)
    builder.finish_chunk()
    # Drop chunks that are only a heading with no content.
    return [chunk for chunk in builder.chunks if len(chunk.text.split()) >= 5]
