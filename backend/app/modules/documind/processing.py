"""The processing pipeline that runs after a successful upload:

extract text -> detect headings -> detect type -> keywords -> chunks -> (optional) embeddings
"""

import logging

import numpy as np
from flask import current_app

from ...extensions import db
from ...models import DocumentChunk
from ...models.document import STATUS_FAILED, STATUS_READY
from .chunking import build_chunks
from .embeddings import dense_encoder
from .parsers import Block, ExtractionError, extract_blocks
from .storage import embedding_path
from .text_analysis import detect_document_type, extract_keywords, word_count

log = logging.getLogger(__name__)


def process_document(document, data: bytes):
    """Fill in the document's text, metadata and chunks. Never raises: on failure the
    document is marked 'failed' with a message the student can read."""
    try:
        _read_document(document, data)
        document.processing_status = STATUS_READY
        document.error_message = None
    except ExtractionError as exc:
        _fail(document, str(exc))
    except Exception:  # unexpected: log details for the developer, show a safe message
        log.exception("Processing failed for document %s", document.id)
        _fail(document, "Something went wrong while reading this file.")


def _read_document(document, data):
    max_pages = current_app.config["MAX_PDF_PAGES"]
    blocks, page_count = extract_blocks(data, document.file_type, max_pages)
    text = "\n\n".join(block.text for block in blocks).strip()
    if len(text.split()) < 5:
        raise ExtractionError("Almost no text was found in this file.")

    limit = current_app.config["MAX_EXTRACTED_CHARS"]
    if len(text) > limit:
        # Be open about it instead of silently cutting: the page shows a notice.
        document.text_truncated = True
        text = text[:limit]
        blocks = _first_blocks(blocks, limit)

    chunks = build_chunks(blocks)
    if not chunks:
        raise ExtractionError("The text could not be split into readable passages.")

    document.extracted_text = text
    document.page_count = page_count
    document.word_count = word_count(text)
    document.detected_type, document.detected_type_reason = detect_document_type(
        text, document.file_type
    )
    document.keywords = extract_keywords([chunk.text for chunk in chunks])
    document.headings = _unique_headings(blocks)[:200]
    _save_chunks(document, chunks)
    _save_embeddings(document, chunks)


def _first_blocks(blocks, limit):
    """The blocks that fit into the character limit."""
    kept, total = [], 0
    for block in blocks:
        room = limit - total
        if len(block.text) > room:
            # Keep the part that fits, so one huge paragraph is shortened, not lost.
            if room > 200:
                kept.append(Block(block.text[:room], block.page, block.is_heading))
            break
        kept.append(block)
        total += len(block.text) + 2
    return kept


def _unique_headings(blocks):
    headings = {}
    for block in blocks:
        if block.is_heading:
            heading = {"text": block.text[:200], "page": block.page}
            headings.setdefault(block.text.lower(), heading)
    return list(headings.values())


def _save_chunks(document, chunks):
    for index, chunk in enumerate(chunks):
        db.session.add(
            DocumentChunk(
                document=document,
                chunk_index=index,
                chunk_text=chunk.text,
                page_number=chunk.page,
                section=chunk.section,
            )
        )


def _save_embeddings(document, chunks):
    """Only when meaning-based search is switched on (see embeddings.py)."""
    encode, model_name = dense_encoder()
    if encode is None:
        return
    db.session.flush()  # we need document.id for the file name
    vectors = np.asarray(encode([chunk.text for chunk in chunks]), dtype="float32")
    np.save(embedding_path(document.student_id, document.id), vectors, allow_pickle=False)
    for index, chunk in enumerate(document.chunks):
        chunk.embedding_reference = index
    document.embedding_model = model_name


def _fail(document, message):
    document.chunks = []  # delete-orphan cascade removes any half-made chunks
    document.processing_status = STATUS_FAILED
    document.error_message = message[:500]
