from __future__ import annotations

import csv
import io
import json
from typing import Any

from app.schemas.roadmap import RoadmapDetail


def _format_duration(minutes: int | None) -> str:
    if not minutes or minutes <= 0:
        return ""
    if minutes < 60:
        return f"{minutes}m"
    hours, rem = divmod(minutes, 60)
    return f"{hours}h" if rem == 0 else f"{hours}h {rem}m"


def _csv_safe(value: Any) -> str:
    """Neutralize spreadsheet formula injection (CSV CWE-1236)."""
    if value is None:
        return ""
    text = str(value)
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{text}"
    return text


def export_roadmap_json(detail: RoadmapDetail) -> str:
    """Export structured JSON matching the canonical ``RoadmapDetail`` schema."""
    payload = detail.model_dump(mode="json")
    return json.dumps(payload, indent=2) + "\n"


def export_roadmap_csv(detail: RoadmapDetail) -> str:
    """Export tasks and subtasks into a formula-safe spreadsheet-compatible CSV."""
    phases_by_id = {p.id: p.title for p in detail.phases}
    nodes_by_id = {n.id: n.title for n in detail.nodes}

    deps_by_target: dict[str, list[str]] = {}
    for edge in detail.edges:
        if edge.edge_type.value in {"prerequisite", "blocks"}:
            src_title = nodes_by_id.get(edge.source_node_id, str(edge.source_node_id))
            deps_by_target.setdefault(str(edge.target_node_id), []).append(src_title)

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "Task ID",
            "Title",
            "Description",
            "Milestone",
            "Parent Task",
            "Type",
            "Status",
            "Difficulty",
            "Estimated Minutes",
            "Dependencies",
            "Day",
            "Time",
            "Recurrence",
        ]
    )

    for node in sorted(detail.nodes, key=lambda n: n.sort_order):
        deps = "; ".join(deps_by_target.get(str(node.id), []))
        writer.writerow(
            [
                _csv_safe(node.id),
                _csv_safe(node.title),
                _csv_safe(node.description or ""),
                _csv_safe(phases_by_id.get(node.phase_id, "") if node.phase_id else ""),
                _csv_safe(nodes_by_id.get(node.parent_node_id, "") if node.parent_node_id else ""),
                _csv_safe(node.node_type.value),
                _csv_safe(node.status.value),
                _csv_safe(node.difficulty.value if node.difficulty else ""),
                _csv_safe(node.estimated_minutes if node.estimated_minutes is not None else ""),
                _csv_safe(deps),
                _csv_safe(node.day_offset + 1 if node.day_offset is not None else ""),
                _csv_safe(node.time_of_day or ""),
                _csv_safe(node.recurrence_rule or ""),
            ]
        )

    return buf.getvalue()


def export_roadmap_markdown(detail: RoadmapDetail) -> str:
    """Export clean, readable Markdown suitable for GitHub and note-taking tools."""
    nodes_by_id = {n.id: n for n in detail.nodes}
    deps_by_target: dict[str, list[str]] = {}
    for edge in detail.edges:
        if (
            edge.edge_type.value in {"prerequisite", "blocks"}
            and edge.source_node_id in nodes_by_id
        ):
            deps_by_target.setdefault(str(edge.target_node_id), []).append(
                nodes_by_id[edge.source_node_id].title
            )

    subtasks_by_parent: dict[str, list[Any]] = {}
    for node in detail.nodes:
        if node.parent_node_id:
            subtasks_by_parent.setdefault(str(node.parent_node_id), []).append(node)

    lines: list[str] = [f"# {detail.title}", ""]
    if detail.description:
        lines.extend([detail.description, ""])

    lines.extend(
        [
            f"- **Category:** {detail.category.value.replace('_', ' ').title()}",
            f"- **Planning Mode:** {detail.planning_mode.value.replace('_', ' ').title()}",
            f"- **Progress:** {detail.progress.progress_pct:.0f}% "
            f"({detail.progress.completed_nodes}/{detail.progress.total_nodes} completed)",
            "",
        ]
    )

    def render_node(node: Any, indent: str = "") -> None:
        mark = "x" if node.status.value == "completed" else " "
        meta_parts: list[str] = []
        if node.difficulty:
            meta_parts.append(node.difficulty.value)
        dur = _format_duration(node.estimated_minutes)
        if dur:
            meta_parts.append(dur)
        if node.day_offset is not None:
            meta_parts.append(f"Day {node.day_offset + 1}")
        if node.time_of_day:
            meta_parts.append(node.time_of_day)
        if node.recurrence_rule:
            meta_parts.append(node.recurrence_rule)
        meta_str = f" _({', '.join(meta_parts)})_" if meta_parts else ""
        lines.append(f"{indent}- [{mark}] **{node.title}**{meta_str}")
        if node.description:
            lines.append(f"{indent}  - {node.description}")
        deps = deps_by_target.get(str(node.id), [])
        if deps:
            lines.append(f"{indent}  - Prerequisites: {', '.join(deps)}")
        for sub in sorted(subtasks_by_parent.get(str(node.id), []), key=lambda s: s.sort_order):
            render_node(sub, indent=indent + "  ")

    sorted_phases = sorted(detail.phases, key=lambda p: p.sort_order)
    phase_ids = {p.id for p in sorted_phases}
    for phase in sorted_phases:
        lines.extend([f"## {phase.title}", ""])
        if phase.description:
            lines.extend([phase.description, ""])
        phase_nodes = [
            n
            for n in sorted(detail.nodes, key=lambda x: x.sort_order)
            if n.phase_id == phase.id and n.parent_node_id is None
        ]
        for node in phase_nodes:
            render_node(node)
        lines.append("")

    ungrouped = [
        n
        for n in sorted(detail.nodes, key=lambda x: x.sort_order)
        if (n.phase_id is None or n.phase_id not in phase_ids) and n.parent_node_id is None
    ]
    if ungrouped:
        lines.extend(["## Tasks", ""])
        for node in ungrouped:
            render_node(node)
        lines.append("")

    return "\n".join(lines).strip() + "\n"


def export_roadmap_pdf(detail: RoadmapDetail) -> bytes:
    """Render a print-ready PDF using PyMuPDF (zero extra binary dependencies)."""
    import fitz

    doc = fitz.open()
    page_w, page_h = 595.0, 842.0  # A4 portrait
    margin = 48.0
    max_y = page_h - 56.0
    brand_rgb = (113 / 255, 56 / 255, 216 / 255)
    dark_rgb = (23 / 255, 21 / 255, 29 / 255)
    muted_rgb = (99 / 255, 95 / 255, 110 / 255)
    success_rgb = (33 / 255, 150 / 255, 107 / 255)

    nodes_by_id = {n.id: n for n in detail.nodes}
    deps_by_target: dict[str, list[str]] = {}
    for edge in detail.edges:
        if (
            edge.edge_type.value in {"prerequisite", "blocks"}
            and edge.source_node_id in nodes_by_id
        ):
            deps_by_target.setdefault(str(edge.target_node_id), []).append(
                nodes_by_id[edge.source_node_id].title
            )
    subtasks_by_parent: dict[str, list[Any]] = {}
    for node in detail.nodes:
        if node.parent_node_id:
            subtasks_by_parent.setdefault(str(node.parent_node_id), []).append(node)

    page = doc.new_page(width=page_w, height=page_h)
    y = margin

    def ensure_space(needed: float) -> None:
        nonlocal page, y
        if y + needed > max_y:
            page = doc.new_page(width=page_w, height=page_h)
            y = margin

    def draw_wrapped(
        text_val: str,
        *,
        x: float,
        fontsize: float,
        color: tuple[float, float, float],
        bold: bool = False,
        line_gap: float = 4.0,
    ) -> None:
        nonlocal y
        fontname = "hebo" if bold else "helv"
        max_chars = max(20, int((page_w - margin - x) / (fontsize * 0.52)))
        words = text_val.split()
        line = ""
        lines: list[str] = []
        for word in words:
            candidate = f"{line} {word}".strip()
            if len(candidate) > max_chars and line:
                lines.append(line)
                line = word
            else:
                line = candidate
        if line:
            lines.append(line)
        for ln in lines or [""]:
            ensure_space(fontsize + line_gap)
            page.insert_text(
                fitz.Point(x, y + fontsize),
                ln,
                fontsize=fontsize,
                fontname=fontname,
                color=color,
            )
            y += fontsize + line_gap

    # Title banner
    page.draw_rect(fitz.Rect(margin, y, page_w - margin, y + 3), color=None, fill=brand_rgb)
    y += 14
    draw_wrapped(detail.title, x=margin, fontsize=20, color=dark_rgb, bold=True, line_gap=6)
    if detail.description:
        draw_wrapped(detail.description, x=margin, fontsize=10, color=muted_rgb, line_gap=4)
    y += 6
    meta_line = (
        f"Category: {detail.category.value.replace('_', ' ').title()}   |   "
        f"Mode: {detail.planning_mode.value.replace('_', ' ').title()}   |   "
        f"Progress: {detail.progress.progress_pct:.0f}% "
        f"({detail.progress.completed_nodes}/{detail.progress.total_nodes})"
    )
    draw_wrapped(meta_line, x=margin, fontsize=9, color=brand_rgb, bold=True, line_gap=6)
    page.draw_line(fitz.Point(margin, y), fitz.Point(page_w - margin, y), color=(0.88, 0.87, 0.92))
    y += 14

    def draw_node(node: Any, indent_x: float) -> None:
        status_mark = "[x]" if node.status.value == "completed" else "[ ]"
        color = success_rgb if node.status.value == "completed" else dark_rgb
        draw_wrapped(
            f"{status_mark} {node.title}",
            x=indent_x,
            fontsize=10,
            color=color,
            bold=node.node_type.value == "milestone",
            line_gap=3,
        )
        details: list[str] = [node.status.value.replace("_", " ").title()]
        if node.difficulty:
            details.append(node.difficulty.value.title())
        dur = _format_duration(node.estimated_minutes)
        if dur:
            details.append(dur)
        if node.day_offset is not None:
            details.append(f"Day {node.day_offset + 1}")
        if node.time_of_day:
            details.append(node.time_of_day)
        draw_wrapped(" · ".join(details), x=indent_x + 14, fontsize=8, color=muted_rgb, line_gap=2)
        deps = deps_by_target.get(str(node.id), [])
        if deps:
            draw_wrapped(
                f"Prerequisites: {', '.join(deps)}",
                x=indent_x + 14,
                fontsize=8,
                color=muted_rgb,
                line_gap=2,
            )
        y_gap()
        for sub in sorted(subtasks_by_parent.get(str(node.id), []), key=lambda s: s.sort_order):
            draw_node(sub, indent_x=indent_x + 18)

    def y_gap(pts: float = 4.0) -> None:
        nonlocal y
        y += pts

    sorted_phases = sorted(detail.phases, key=lambda p: p.sort_order)
    phase_ids = {p.id for p in sorted_phases}
    for phase in sorted_phases:
        ensure_space(28)
        draw_wrapped(phase.title, x=margin, fontsize=13, color=dark_rgb, bold=True, line_gap=4)
        for node in sorted(
            (n for n in detail.nodes if n.phase_id == phase.id and n.parent_node_id is None),
            key=lambda x: x.sort_order,
        ):
            draw_node(node, indent_x=margin + 6)
        y_gap(8)

    ungrouped = sorted(
        (
            n
            for n in detail.nodes
            if (n.phase_id is None or n.phase_id not in phase_ids) and n.parent_node_id is None
        ),
        key=lambda x: x.sort_order,
    )
    if ungrouped:
        ensure_space(28)
        draw_wrapped("Tasks", x=margin, fontsize=13, color=dark_rgb, bold=True, line_gap=4)
        for node in ungrouped:
            draw_node(node, indent_x=margin + 6)

    # Page numbering footer on every page
    total_pages = doc.page_count
    for idx in range(total_pages):
        pg = doc.load_page(idx)
        footer = f"Page {idx + 1} of {total_pages}"
        pg.insert_text(
            fitz.Point(page_w - margin - 62, page_h - 28),
            footer,
            fontsize=8,
            fontname="helv",
            color=muted_rgb,
        )

    pdf_bytes = bytes(doc.tobytes())
    doc.close()
    return pdf_bytes
