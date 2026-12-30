# Roadmap Exports

Authenticated endpoint: `GET /api/v1/roadmaps/{roadmap_id}/export/{pdf|json|csv|markdown}`.

| Format | Content-Type | Notes |
| :--- | :--- | :--- |
| **PDF** | `application/pdf` | Print-ready A4 layout rendered via PyMuPDF with title banner, category, progress, phases, tasks/subtasks, dependencies, difficulty, duration, and `Page X of Y` footers. |
| **JSON** | `application/json` | Portable structured export matching `RoadmapDetail` / `contracts/roadmap_schema.v1.json`. |
| **CSV** | `text/csv` | Spreadsheet export (`Task ID`, `Title`, `Description`, `Milestone`, `Parent Task`, `Type`, `Status`, `Difficulty`, `Estimated Minutes`, `Dependencies`, `Day`, `Time`, `Recurrence`) with formula-injection neutralization (`'`). |
| **Markdown** | `text/markdown` | GitHub/Notion/Obsidian checklist format with metadata summary, indented subtasks, and prerequisite notes. |

All exports require verified JWT ownership and PostgreSQL RLS `user_session()`.
