# Planning Engine & Completeness Validation

## Supported Categories (8)

`daily_routine`, `learning`, `academic`, `software_project`, `business_plan`, `fitness_wellness`, `travel`, `general`.

## Supported Planning Modes (5)

| Mode | Typical Use Cases | Structure |
| :--- | :--- | :--- |
| `chronological` | Travel itineraries, time-blocked schedules | Ordered by `day_offset` and `time_of_day` |
| `dependency_dag` | Software engineering projects | Strict acyclic `prerequisite` / `blocks` graph |
| `milestone_phased` | Business plans, learning goals, general projects | Phased objectives & milestones |
| `recurring_cadence` | Daily routines, fitness habits | Repeating items with `recurrence_rule` |
| `hybrid` | Academic syllabuses, mixed plans | Phased structure + concept prerequisites + schedules |

Explicit `preferred_category` and `preferred_planning_mode` parameters always override heuristic inference. Sparse or mixed-intent inputs generate honest `ambiguity_warnings`.

## Completeness Validation (`completeness_service.py`)

Every generated draft is audited against its extracted `SourceSegment` list:
- Marks a segment **covered** only when explicitly cited in `source_refs` or supported by ≥ 35% keyword overlap.
- Preserves uncovered segments verbatim (truncated snippet + page/heading) inside `preserved_source_notes`.
- Flags unknown `source_refs`, missing segments, and AI-estimated durations transparently.
- Never reports `100%` coverage when unknown references or unmapped segments exist.
