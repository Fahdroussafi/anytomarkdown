#!/usr/bin/env python3
"""High-fidelity PDF -> DOCX / PPTX converter for FlipKit using PyMuPDF."""

import io
import os
import re
import sys
import pymupdf
from docx import Document
from docx.enum.section import WD_SECTION
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls
from docx.shared import Pt
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.util import Pt as PptxPt

XML_CTRL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")
VML_NS = (
    'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
    'xmlns:v="urn:schemas-microsoft-com:vml" '
    'xmlns:o="urn:schemas-microsoft-com:office:office"'
)


def clean_xml_text(text: str) -> str:
    return XML_CTRL_RE.sub("", text or "")


def esc_xml(text: str) -> str:
    return (
        clean_xml_text(text)
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def map_font(pdf_font: str, flags: int = 0) -> tuple[str, str]:
    low = (pdf_font or "").lower()
    bold = bool(flags & 16)
    italic = bool(flags & 2)
    if any(k in low for k in ("times", "serif", "georgia", "garamond", "cambria")):
        m = "tibi" if (bold and italic) else "tibo" if bold else "tiit" if italic else "tiro"
        return ("Liberation Serif", m)
    if any(k in low for k in ("mono", "courier", "consolas", "sourcecode")):
        m = "cobi" if (bold and italic) else "cobo" if bold else "coit" if italic else "cour"
        return ("Liberation Mono", m)
    m = "hebi" if (bold and italic) else "hebo" if bold else "heit" if italic else "helv"
    return ("Liberation Sans", m)


def render_clean_bg_png(doc: pymupdf.Document, page_idx: int, text_dict: dict) -> bytes:
    bg_doc = pymupdf.open()
    try:
        bg_doc.insert_pdf(doc, from_page=page_idx, to_page=page_idx)
        bg_page = bg_doc[0]
        for block in text_dict.get("blocks", []):
            if block.get("type") != 0:
                continue
            for line in block.get("lines", []):
                bbox = line.get("bbox")
                if bbox:
                    bg_page.add_redact_annot(pymupdf.Rect(bbox), fill=False)
        bg_page.apply_redactions(
            images=pymupdf.PDF_REDACT_IMAGE_NONE,
            graphics=pymupdf.PDF_REDACT_LINE_ART_NONE,
        )
        return bg_page.get_pixmap(dpi=150).tobytes("png")
    finally:
        bg_doc.close()


def measure_line_fit(spans: list[dict], pdf_w: float) -> tuple[float, float]:
    est_w = 0.0
    for span in spans:
        _, mfont = map_font(span.get("font", ""), span.get("flags", 0))
        sz = max(4.0, span.get("size", 11.0))
        txt = clean_xml_text(span.get("text", ""))
        if txt:
            est_w += pymupdf.get_text_length(txt, fontname=mfont, fontsize=sz)
    target_w = max(8.0, pdf_w * 0.95)
    fit = min(1.0, target_w / est_w) if est_w > target_w else 1.0
    fit = max(0.78, fit)
    return (fit, est_w)


def convert_pdf_to_docx(input_pdf: str, output_docx: str, max_pages: int) -> None:
    doc_pdf = pymupdf.open(input_pdf)
    try:
        page_count = min(len(doc_pdf), max_pages)
        if page_count == 0:
            raise ValueError("PDF has no pages")

        word = Document()
        shape_id = 10
        bg_id = 1

        for page_idx in range(page_count):
            page = doc_pdf[page_idx]
            w_pt, h_pt = float(page.rect.width), float(page.rect.height)
            sec = word.sections[0] if page_idx == 0 else word.add_section(WD_SECTION.NEW_PAGE)
            sec.page_width = Pt(w_pt)
            sec.page_height = Pt(h_pt)
            sec.top_margin = Pt(0)
            sec.bottom_margin = Pt(0)
            sec.left_margin = Pt(0)
            sec.right_margin = Pt(0)
            sec.header_distance = Pt(0)
            sec.footer_distance = Pt(0)

            text_dict = page.get_text("dict")
            png_bytes = render_clean_bg_png(doc_pdf, page_idx, text_dict)

            para = word.add_paragraph()
            para.paragraph_format.space_before = Pt(0)
            para.paragraph_format.space_after = Pt(0)
            run = para.add_run()
            inline_shape = run.add_picture(io.BytesIO(png_bytes), width=Pt(w_pt), height=Pt(h_pt))
            inline = inline_shape._inline
            cx, cy = int(Pt(w_pt)), int(Pt(h_pt))
            anchor_xml = (
                f'<wp:anchor {nsdecls("wp", "a", "pic", "r")} distT="0" distB="0" distL="0" distR="0" '
                f'simplePos="0" relativeHeight="0" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1">'
                f'<wp:simplePos x="0" y="0"/>'
                f'<wp:positionH relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionH>'
                f'<wp:positionV relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionV>'
                f'<wp:extent cx="{cx}" cy="{cy}"/>'
                f'<wp:effectExtent l="0" t="0" r="0" b="0"/>'
                f'<wp:wrapNone/>'
                f'<wp:docPr id="{bg_id}" name="PageBg{bg_id}"/>'
                f'<wp:cNvGraphicFramePr/>'
                f"</wp:anchor>"
            )
            bg_id += 1
            anchor = parse_xml(anchor_xml)
            anchor.append(inline.graphic)
            drawing = inline.getparent()
            drawing.remove(inline)
            drawing.append(anchor)

            for block in text_dict.get("blocks", []):
                if block.get("type") != 0:
                    continue
                for line in block.get("lines", []):
                    spans = [s for s in line.get("spans", []) if clean_xml_text(s.get("text", ""))]
                    if not spans or not any(clean_xml_text(s["text"]).strip() for s in spans):
                        continue
                    x0, y0, x1, y1 = line["bbox"]
                    pdf_w = max(8.0, x1 - x0)
                    fit, est_w = measure_line_fit(spans, pdf_w)
                    w_box = min(w_pt - x0 - 2.0, max(pdf_w + 26.0, est_w * fit * 1.06 + 24.0))
                    h_box = max(12.0, (y1 - y0) + 8.0)

                    runs_xml = []
                    for s in spans:
                        flags = s.get("flags", 0)
                        font_name, _ = map_font(s.get("font", ""), flags)
                        sz = max(4.0, s.get("size", 11.0) * fit)
                        half_pt = max(8, int(round(sz * 2)))
                        c = s.get("color", 0)
                        hex_c = f"{(c >> 16) & 255:02X}{(c >> 8) & 255:02X}{c & 255:02X}"
                        rpr = (
                            f'<w:rPr><w:rFonts w:ascii="{font_name}" w:hAnsi="{font_name}" w:cs="{font_name}"/>'
                            f'<w:sz w:val="{half_pt}"/><w:szCs w:val="{half_pt}"/><w:color w:val="{hex_c}"/>'
                        )
                        if flags & 16:
                            rpr += "<w:b/>"
                        if flags & 2:
                            rpr += "<w:i/>"
                        rpr += "</w:rPr>"
                        runs_xml.append(
                            f'<w:r>{rpr}<w:t xml:space="preserve">{esc_xml(s["text"])}</w:t></w:r>'
                        )

                    pict_xml = (
                        f"<w:pict {VML_NS}>"
                        f'<v:rect id="tb_{shape_id}" style="position:absolute;margin-left:{x0:.2f}pt;'
                        f"margin-top:{max(0.0, y0 - 1.5):.2f}pt;width:{w_box:.2f}pt;height:{h_box:.2f}pt;"
                        f'z-index:{shape_id};mso-position-horizontal-relative:page;mso-position-vertical-relative:page" '
                        f'filled="f" stroked="f">'
                        f'<v:textbox inset="0,0,0,0"><w:txbxContent>'
                        f'<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr>{"".join(runs_xml)}</w:p>'
                        f"</w:txbxContent></v:textbox></v:rect></w:pict>"
                    )
                    r_el = OxmlElement("w:r")
                    r_el.append(parse_xml(pict_xml))
                    para._p.append(r_el)
                    shape_id += 1

        word.save(output_docx)
    finally:
        doc_pdf.close()


def convert_pdf_to_pptx(input_pdf: str, output_pptx: str, max_pages: int) -> None:
    doc = pymupdf.open(input_pdf)
    try:
        page_count = min(len(doc), max_pages)
        if page_count == 0:
            raise ValueError("PDF has no pages")

        first_rect = doc[0].rect
        prs = Presentation()
        prs.slide_width = PptxPt(first_rect.width)
        prs.slide_height = PptxPt(first_rect.height)
        blank_layout = prs.slide_layouts[6]

        for idx in range(page_count):
            page = doc[idx]
            text_dict = page.get_text("dict")
            rect = page.rect

            sx = first_rect.width / rect.width if rect.width else 1.0
            sy = first_rect.height / rect.height if rect.height else 1.0
            fit_scale = min(sx, sy)
            off_x = (first_rect.width - rect.width * fit_scale) / 2.0
            off_y = (first_rect.height - rect.height * fit_scale) / 2.0

            png_bytes = render_clean_bg_png(doc, idx, text_dict)
            slide = prs.slides.add_slide(blank_layout)
            slide.shapes.add_picture(
                io.BytesIO(png_bytes),
                PptxPt(off_x),
                PptxPt(off_y),
                PptxPt(rect.width * fit_scale),
                PptxPt(rect.height * fit_scale),
            )

            for block in text_dict.get("blocks", []):
                if block.get("type") != 0:
                    continue
                for line in block.get("lines", []):
                    spans = [s for s in line.get("spans", []) if clean_xml_text(s.get("text", ""))]
                    if not spans or not any(clean_xml_text(s["text"]).strip() for s in spans):
                        continue
                    x0, y0, x1, y1 = line["bbox"]
                    pdf_w = max(8.0, x1 - x0)
                    fit, est_w = measure_line_fit(spans, pdf_w)
                    w_box = min(
                        rect.width * fit_scale - x0 * fit_scale - 2.0,
                        max(pdf_w * fit_scale + 22.0, est_w * fit * fit_scale * 1.06 + 18.0),
                    )
                    h_box = max(10.0, (y1 - y0) * fit_scale + 6.0)

                    tb = slide.shapes.add_textbox(
                        PptxPt(off_x + x0 * fit_scale),
                        PptxPt(off_y + y0 * fit_scale),
                        PptxPt(max(12.0, w_box)),
                        PptxPt(h_box),
                    )
                    tf = tb.text_frame
                    tf.word_wrap = False
                    tf.margin_left = 0
                    tf.margin_right = 0
                    tf.margin_top = 0
                    tf.margin_bottom = 0
                    p = tf.paragraphs[0]
                    for span in spans:
                        flags = span.get("flags", 0)
                        font_name, _ = map_font(span.get("font", ""), flags)
                        run = p.add_run()
                        run.text = clean_xml_text(span["text"])
                        run.font.size = PptxPt(max(4.0, span.get("size", 11.0) * fit_scale * fit))
                        run.font.name = font_name
                        run.font.bold = bool(flags & 16)
                        run.font.italic = bool(flags & 2)
                        c = span.get("color", 0)
                        run.font.color.rgb = RGBColor((c >> 16) & 0xFF, (c >> 8) & 0xFF, c & 0xFF)

        prs.save(output_pptx)
    finally:
        doc.close()


def main() -> int:
    if len(sys.argv) < 4:
        sys.stderr.write("Usage: pdf_convert.py <docx|pptx> <input.pdf> <output_file> [max_pages]\n")
        return 2
    mode = sys.argv[1].lower()
    src = sys.argv[2]
    dst = sys.argv[3]
    max_pages = int(sys.argv[4]) if len(sys.argv) > 4 else 30
    os.makedirs(os.path.dirname(os.path.abspath(dst)), exist_ok=True)
    if mode == "docx":
        convert_pdf_to_docx(src, dst, max_pages)
    elif mode == "pptx":
        convert_pdf_to_pptx(src, dst, max_pages)
    else:
        sys.stderr.write(f"Unknown mode: {mode}\n")
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
