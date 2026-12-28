"""Regression tests for problems found in the full backend check of 2026-12-25."""

import io

import pytest
from flask import g
from sqlalchemy.exc import IntegrityError

from app.models import Document, User
from app.modules.documind import upload_service
from app.modules.documind.parsers import _clean, extract_lines
from app.modules.documind.validation import UploadError, clean_display_name, validate_upload
from tests import samples
from tests.conftest import login, register


def upload(client, data, name):
    return client.post(
        "/documind/upload",
        data={"file": (io.BytesIO(data), name), "category": "notes"},
        content_type="multipart/form-data",
        follow_redirects=True,
    )


def pdf_with(obj, **save):
    import pymupdf as fitz

    doc = fitz.open(stream=samples.make_pdf(), filetype="pdf")
    xref = doc.get_new_xref()
    doc.update_object(xref, obj)
    doc.xref_set_key(doc.pdf_catalog(), "OpenAction", f"{xref} 0 R")
    return doc.tobytes(garbage=1, **save)


def plain_resume_pdf():
    """A resume where headings look like normal text, so a PDF reader sees one big block."""
    import pymupdf as fitz

    doc = fitz.open()
    page, y = doc.new_page(), 60
    for heading, lines in samples.RESUME_SECTIONS:
        for line in [heading] + lines:
            page.insert_text((50, y), line, fontsize=10)
            y += 13
    return doc.tobytes()


# ---------- Upload and download safety ----------
def test_script_hidden_in_compressed_pdf_object_is_blocked():
    data = pdf_with("<</S/JavaScript/JS(app.alert\\(1\\))>>", deflate=True, use_objstms=1)
    assert b"/JavaScript" not in data  # really hidden from a plain byte search
    with pytest.raises(UploadError, match="scripts or launch"):
        validate_upload("a.pdf", data, {"pdf"}, 10**7)


def test_script_with_hex_name_is_blocked():
    data = samples.make_pdf().replace(
        b"/Type/Catalog", b"/Type/Catalog/OpenAction<</S/J#61vaScript/J#53(x)>>"
    )
    assert b"J#61vaScript" in data
    with pytest.raises(UploadError, match="scripts or launch"):
        validate_upload("a.pdf", data, {"pdf"}, 10**7)


def test_script_action_after_end_of_file_is_blocked():
    with pytest.raises(UploadError, match="scripts or launch"):
        validate_upload(
            "a.pdf", samples.make_pdf() + b"9 0 obj<</S /JavaScript /JS (x)>>endobj", {"pdf"}, 10**7
        )


def test_link_to_a_javascript_tutorial_is_not_blocked():
    data = pdf_with("<</S/URI/URI(https://example.com/JavaScript/intro \\(JS\\) (/JS here))>>")
    assert validate_upload("a.pdf", data, {"pdf"}, 10**7) == "pdf"


@pytest.mark.parametrize(
    "raw,clean",
    [
        ("नोट्स युनिट १.pdf", "नोट्स_युनिट_१.pdf"),
        ("../../etc/नोट्स.pdf", "नोट्स.pdf"),
        ("..\\..\\x.pdf", "x.pdf"),
        ("नोट्स\u202efdp.exe.pdf", "नोट्सfdp.exe.pdf"),
        ("a\r\nनb.txt", "aनb.txt"),
        ("", "document"),
    ],
)
def test_display_names(raw, clean):
    assert clean_display_name(raw) == clean


def test_long_name_keeps_its_extension():
    name = clean_display_name("a" * 400 + ".pdf")
    assert len(name) == 255 and name.endswith(".pdf")


def test_marathi_file_name_survives_download(client, app):
    register(client)
    upload(client, samples.make_pdf(), "नोट्स.pdf")
    doc = Document.query.one()
    header = client.get(f"/documind/{doc.id}/download").headers["Content-Disposition"]
    assert (
        header.startswith("attachment")
        and "filename*=UTF-8''%E0" in header
        and header.endswith(".pdf")
    )


def test_same_file_sent_twice_at_once(client, app, monkeypatch):
    """The second request passes the duplicate check before the first one has been saved."""
    register(client)
    user = User.query.one()
    real_save = upload_service.new_stored_name
    data = samples.make_txt()

    def save_other_copy_first(ext):
        monkeypatch.setattr(upload_service, "new_stored_name", real_save)
        import hashlib

        from app.extensions import db

        db.session.add(
            Document(
                student_id=user.id,
                original_name="n.txt",
                stored_name="x.txt",
                file_type="txt",
                file_size=1,
                sha256=hashlib.sha256(data).hexdigest(),
            )
        )
        db.session.commit()
        return real_save(ext)

    monkeypatch.setattr(upload_service, "new_stored_name", save_other_copy_first)
    assert "already uploaded" in upload(client, data, "n.txt").get_data(as_text=True)
    assert Document.query.count() == 1


# ---------- Reading files ----------
def test_huge_single_paragraph_is_shortened_not_lost(client, app):
    register(client)
    upload(
        client,
        " ".join(f"Sentence number {i} explains neural networks." for i in range(25000)).encode(),
        "big.txt",
    )
    doc = Document.query.one()
    assert doc.is_ready and doc.text_truncated and len(doc.chunks) > 100


def test_control_characters_are_removed():
    assert _clean("a\x00b\x01 c\ud800") == "ab c"


def test_pdf_resume_with_plain_headings_is_split_into_sections(client, app):
    from app.models import Resume

    assert "Skills" in extract_lines(plain_resume_pdf(), "pdf").splitlines()
    register(client)
    client.post(
        "/careermap/resume",
        data={"file": (io.BytesIO(plain_resume_pdf()), "cv.pdf")},
        content_type="multipart/form-data",
    )
    data = Resume.query.one().extracted_data
    assert {"skills", "projects", "education", "experience", "certifications"} <= set(
        data["sections_found"]
    )
    assert data["name"] == "Priya Sharma"
    assert data["skills"]["Java"]["level"] == 1 and data["skills"]["Pandas"]["level"] >= 2


# ---------- Sessions ----------
def status(client, url="/dashboard"):
    """Open a page as this browser only (tests share one app context, where Flask-Login caches the user)."""
    g.pop("_login_user", None)
    return client.get(url).status_code


def test_password_change_logs_out_other_devices(client, app):
    register(client)
    other = app.test_client()
    g.pop("_login_user", None)
    login(other)
    assert status(other) == 200
    g.pop("_login_user", None)
    client.post(
        "/profile/password",
        data={"pw-current": "secret123", "pw-password": "newpass123", "pw-confirm": "newpass123"},
    )
    assert status(client) == 200
    assert status(other) == 302


def test_old_cookie_cannot_open_a_new_account_with_the_same_id(client, app):
    register(client)
    old = app.test_client()
    g.pop("_login_user", None)
    login(old)
    assert status(old) == 200
    g.pop("_login_user", None)
    old_id = User.query.one().id
    client.post("/profile/delete", data={"del-password": "secret123", "del-confirm_text": "DELETE"})
    from app.extensions import db

    new = User(id=old_id, name="Carol", email="carol@example.com")
    new.set_password("secret123")
    db.session.add(new)
    db.session.commit()
    assert status(old) == 302


# ---------- Bad input gives a clear page, not a server error ----------
@pytest.mark.parametrize(
    "url",
    [
        "/documind/3000000000",
        "/documind/99999999999999999999999/download",
        "/edupredict/records/3000000000/edit",
        "/careermap/career/3000000000",
        "/report/3000000000",
    ],
)
def test_huge_id_is_not_found(client, url):
    register(client)
    assert client.get(url).status_code == 404


def test_duplicate_save_gives_a_clear_page(app, client):
    @app.get("/_test-duplicate")
    def duplicate():
        raise IntegrityError("insert", {}, Exception("unique"))

    resp = client.get("/_test-duplicate")
    assert resp.status_code == 409 and b"already saved" in resp.data
