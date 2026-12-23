"""ReportLab official academic transcript PDF generator with embedded QR code."""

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


def generate_transcript_pdf(payload: dict[str, Any]) -> bytes:
    """
    Generate an official ReportLab PDF transcript with an embedded QR code
    pointing to `payload["verification_url"]`.

    Note: The QR code and all academic details are embedded *before* PAdES
    cryptographic signing so the signature covers the entire document.
    """
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=14 * mm,
        bottomMargin=14 * mm,
        title=f"Official Academic Transcript - {payload.get('reference_code', '')}",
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
    elements.append(Paragraph("OFFICE OF THE REGISTRAR • OFFICIAL ACADEMIC TRANSCRIPT", styles["subtitle"]))

    def _e(val: Any, default: str = "N/A") -> str:
        raw = default if val is None or val == "" else str(val)
        return xml_escape(raw)

    meta_rows = [
        [
            Paragraph(f"<b>Transcript Ref:</b> {_e(payload.get('reference_code'))} (v{_e(payload.get('version', 1), '1')})", styles["body"]),
            Paragraph(f"<b>Verification ID:</b> {_e(payload.get('verification_id'))}", styles["body"]),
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
                    f"<b>Issued To:</b> {_e(recipient.get('name'), '')} ({_e(recipient.get('organization'), '')})",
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

    # Summary & High-Resolution QR Code Verification Footer
    verification_url = payload.get("verification_url", "")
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

    doc.build(elements)
    return buffer.getvalue()
