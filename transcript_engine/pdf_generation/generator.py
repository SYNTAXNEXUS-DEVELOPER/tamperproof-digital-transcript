"""ReportLab academic transcript PDF generator with embedded QR code.

Official PDFs carry the QR code and tamper-evident signature wording.
Draft PDFs (payload is_draft true) are marked DRAFT in the header, in a
watermark on every page, and in the footer, with no QR code, no
verification ID, and no signature wording.
"""

from io import BytesIO
from typing import Any
from xml.sax.saxutils import escape as xml_escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    Image,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from transcript_engine.qr_verification import generate_qr_png_bytes


NAVY = colors.HexColor("#0F172A")
SLATE = colors.HexColor("#334155")
MUTED = colors.HexColor("#64748B")
BORDER = colors.HexColor("#CBD5E1")
LIGHT_BG = colors.HexColor("#F8FAFC")
ACCENT = colors.HexColor("#1E3A8A")


def _build_styles():
    base = getSampleStyleSheet()
    return {
        "title": ParagraphStyle(
            "TranscriptTitle",
            parent=base["Heading1"],
            fontName="Helvetica-Bold",
            fontSize=15,
            leading=19,
            textColor=NAVY,
            spaceAfter=2,
        ),
        "subtitle": ParagraphStyle(
            "TranscriptSubtitle",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=10,
            leading=13,
            textColor=ACCENT,
            spaceAfter=6,
        ),
        "section": ParagraphStyle(
            "TranscriptSection",
            parent=base["Heading2"],
            fontName="Helvetica-Bold",
            fontSize=10,
            leading=13,
            textColor=NAVY,
            spaceBefore=8,
            spaceAfter=4,
        ),
        "body": ParagraphStyle(
            "TranscriptBody",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.5,
            leading=11.5,
            textColor=SLATE,
        ),
        "small": ParagraphStyle(
            "TranscriptSmall",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=7.5,
            leading=10,
            textColor=MUTED,
        ),
    }


def _draft_watermark(canvas, doc):
    """Draw a large diagonal DRAFT watermark plus a draft header line."""
    canvas.saveState()
    canvas.setFillColor(colors.HexColor("#B91C1C"))
    canvas.setFont("Helvetica-Bold", 13)
    canvas.drawCentredString(A4[0] / 2, A4[1] - 10 * mm, "DRAFT - NOT FOR OFFICIAL USE")
    canvas.setFillColor(colors.HexColor("#FECACA"))
    canvas.setFont("Helvetica-Bold", 90)
    canvas.translate(A4[0] / 2, A4[1] / 2)
    canvas.rotate(35)
    canvas.drawCentredString(0, 0, "DRAFT")
    canvas.restoreState()


def generate_transcript_pdf(payload: dict[str, Any]) -> bytes:
    """
    Generate an official ReportLab PDF transcript with an embedded QR code
    pointing to `payload["verification_url"]`.

    Note: The QR code and all academic details are embedded *before* PAdES
    cryptographic signing so the signature covers the entire document.
    """
    is_draft = bool(payload.get("is_draft")) or payload.get("document_status") == "DRAFT"
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=18 * mm if is_draft else 14 * mm,
        bottomMargin=14 * mm,
        title=(
            f"DRAFT Academic Transcript - {payload.get('reference_code', '')}"
            if is_draft
            else f"Official Academic Transcript - {payload.get('reference_code', '')}"
        ),
        author=payload.get("institution", "University Academic Registry"),
    )
    styles = _build_styles()
    student = payload.get("student", {})
    recipient = payload.get("recipient", {})
    courses = payload.get("courses", [])

    elements = []

    # Header block
    institution = xml_escape(str(payload.get("institution", "University of Science and Technology")))
    elements.append(Paragraph(institution.upper(), styles["title"]))
    if is_draft:
        elements.append(
            Paragraph(
                "ACADEMIC REGISTRY • DRAFT ACADEMIC TRANSCRIPT - NOT FOR OFFICIAL USE",
                styles["subtitle"],
            )
        )
        elements.append(
            Paragraph(
                "DRAFT: This document is not signed, has not been issued, and must "
                "not be presented as an official transcript.",
                styles["body"],
            )
        )
    else:
        elements.append(
            Paragraph("ACADEMIC REGISTRY • OFFICIAL ACADEMIC TRANSCRIPT", styles["subtitle"])
        )

    def _e(val: Any, default: str = "N/A") -> str:
        raw = default if val is None or val == "" else str(val)
        return xml_escape(raw)

    meta_rows = [
        [
            Paragraph(f"<b>Transcript Ref:</b> {_e(payload.get('reference_code'))} (v{_e(payload.get('version', 1), '1')})", styles["body"]),
            Paragraph(
                "<b>Status:</b> DRAFT - NOT ISSUED"
                if is_draft
                else f"<b>Verification ID:</b> {_e(payload.get('verification_id'))}",
                styles["body"],
            ),
        ],
        [
            Paragraph(f"<b>Student Name:</b> {_e(student.get('full_name'))}", styles["body"]),
            Paragraph(f"<b>Matriculation No:</b> {_e(student.get('matric_number'))}", styles["body"]),
        ],
        [
            Paragraph(f"<b>Faculty:</b> {_e(student.get('faculty'))}", styles["body"]),
            Paragraph(f"<b>Department:</b> {_e(student.get('department'))}", styles["body"]),
        ],
        [
            Paragraph(f"<b>Programme:</b> {_e(student.get('programme'))}", styles["body"]),
            Paragraph(
                f"<b>Session Span:</b> {_e(student.get('admission_year'), '')} – {_e(student.get('graduation_year') or 'Present', 'Present')}",
                styles["body"],
            ),
        ],
        [
            Paragraph(
                f"<b>Cumulative GPA:</b> {float(student.get('cgpa', 0.0)):.2f} / {float(student.get('gpa_scale', 5.0)):.2f}",
                styles["body"],
            ),
            Paragraph(f"<b>Classification:</b> {_e(student.get('standing'))}", styles["body"]),
        ],
    ]
    if recipient.get("organization") or recipient.get("name"):
        meta_rows.append(
            [
                Paragraph(
                    f"<b>{'Prepared For' if is_draft else 'Issued To'}:</b> {_e(recipient.get('name'), '')} ({_e(recipient.get('organization'), '')})",
                    styles["body"],
                ),
                Paragraph(f"<b>Generated (UTC):</b> {_e(payload.get('generated_at'), '')}", styles["body"]),
            ]
        )

    meta_table = Table(meta_rows, colWidths=[89 * mm, 89 * mm])
    meta_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), LIGHT_BG),
                ("BOX", (0, 0), (-1, -1), 0.75, BORDER),
                ("INNERGRID", (0, 0), (-1, -1), 0.35, BORDER),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    elements.append(meta_table)
    elements.append(Spacer(1, 5 * mm))

    # Academic Coursework Table
    elements.append(Paragraph("APPROVED ACADEMIC RECORD", styles["section"]))
    course_rows = [
        ["Session", "Semester", "Code", "Course Title", "Units", "Score", "Grade", "GP"]
    ]
    for c in courses:
        course_rows.append(
            [
                str(c.get("session", "")),
                str(c.get("semester", "")),
                str(c.get("course_code", "")),
                Paragraph(xml_escape(str(c.get("course_title", ""))), styles["small"]),
                str(c.get("credit_unit", "")),
                f"{float(c.get('score', 0)):.0f}",
                str(c.get("grade", "")),
                f"{float(c.get('grade_point', 0)):.1f}",
            ]
        )
    if not courses:
        course_rows.append(["—", "—", "—", "No approved course results recorded.", "—", "—", "—", "—"])

    course_table = Table(
        course_rows,
        colWidths=[20 * mm, 19 * mm, 20 * mm, 67 * mm, 12 * mm, 14 * mm, 13 * mm, 13 * mm],
        repeatRows=1,
    )
    course_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, 0), 8),
                ("FONTNAME", (0, 1), (-1, -1), "Helvetica"),
                ("FONTSIZE", (0, 1), (-1, -1), 7.5),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, LIGHT_BG]),
                ("BOX", (0, 0), (-1, -1), 0.75, BORDER),
                ("INNERGRID", (0, 0), (-1, -1), 0.35, BORDER),
                ("ALIGN", (4, 0), (-1, -1), "CENTER"),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 3.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5),
            ]
        )
    )
    elements.append(course_table)
    elements.append(Spacer(1, 5 * mm))

    # Summary footer. Official PDFs get the QR code and signature wording.
    # Drafts get neither, so a draft cannot be mistaken for an issued copy.
    verification_url = payload.get("verification_url", "")
    if is_draft:
        qr_img = Paragraph(
            "<b>DRAFT</b><br/>Not signed.<br/>Not issued.<br/>No verification code.",
            styles["body"],
        )
        summary_text = Paragraph(
            (
                f"<b>Academic Summary:</b> Total Credits Earned: {_e(student.get('total_credits', 0), '0')} &nbsp;|&nbsp; "
                f"CGPA: {float(student.get('cgpa', 0.0)):.2f}/{float(student.get('gpa_scale', 5.0)):.2f} &nbsp;|&nbsp; "
                f"Standing: {_e(student.get('standing'))}<br/><br/>"
                "<b>DRAFT - NOT FOR OFFICIAL USE:</b> This draft is unsigned and has not "
                "been issued. It carries no verification code and must not be presented "
                "to any institution as an official transcript."
            ),
            styles["small"],
        )
    else:
        qr_bytes = generate_qr_png_bytes(
            verification_url or str(payload.get("verification_id", "")),
            box_size=14,
            border=4,
        )
        qr_img = Image(BytesIO(qr_bytes), width=38 * mm, height=38 * mm)
        summary_text = Paragraph(
            (
                f"<b>Academic Summary:</b> Total Credits Earned: {_e(student.get('total_credits', 0), '0')} &nbsp;|&nbsp; "
                f"CGPA: {float(student.get('cgpa', 0.0)):.2f}/{float(student.get('gpa_scale', 5.0)):.2f} &nbsp;|&nbsp; "
                f"Standing: {_e(student.get('standing'))}<br/><br/>"
                f"<b>Verification Reference:</b> {_e(payload.get('verification_id'))}<br/>"
                "<b>Tamper-Evident Cryptographic Seal:</b> This document is digitally signed with an institutional "
                "PAdES X.509 certificate. Any post-issuance modification to grades, identity, or metadata invalidates "
                "the embedded digital signature.<br/>"
                f"<b>Verify Online:</b> {_e(verification_url, '')}"
            ),
            styles["small"],
        )

    footer_table = Table([[summary_text, qr_img]], colWidths=[134 * mm, 44 * mm])
    footer_table.setStyle(
        TableStyle(
            [
                ("BOX", (0, 0), (-1, -1), 0.75, BORDER),
                ("BACKGROUND", (0, 0), (-1, -1), LIGHT_BG),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("ALIGN", (1, 0), (1, 0), "CENTER"),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    elements.append(footer_table)

    if is_draft:
        doc.build(elements, onFirstPage=_draft_watermark, onLaterPages=_draft_watermark)
    else:
        doc.build(elements)
    return buffer.getvalue()
