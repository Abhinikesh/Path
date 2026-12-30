from __future__ import annotations

import re
from dataclasses import dataclass, field

from app.schemas.common import PlanningMode, RoadmapCategory

_CATEGORY_KEYWORDS: dict[RoadmapCategory, tuple[str, ...]] = {
    RoadmapCategory.DAILY_ROUTINE: (
        "wake up",
        "brush teeth",
        "morning routine",
        "evening routine",
        "daily routine",
        "bedtime",
        "sleep",
        "breakfast",
        "lunch",
        "dinner",
        "habit",
        "every day",
        "daily schedule",
    ),
    RoadmapCategory.TRAVEL: (
        "itinerary",
        "flight",
        "hotel",
        "accommodation",
        "airport",
        "passport",
        "booking",
        "check-in",
        "train",
        "destination",
        "trip",
        "travel",
        "day 1",
        "sightseeing",
    ),
    RoadmapCategory.ACADEMIC: (
        "syllabus",
        "semester",
        "exam",
        "examination",
        "unit ",
        "chapter ",
        "midterm",
        "question bank",
        "revision",
        "assignment",
        "lecture",
        "credits",
        "homework",
    ),
    RoadmapCategory.SOFTWARE_PROJECT: (
        "api",
        "backend",
        "frontend",
        "database",
        "architecture",
        "deployment",
        "docker",
        "microservice",
        "fastapi",
        "react",
        "kubernetes",
        "ci/cd",
        "unit test",
        "endpoint",
        "schema",
    ),
    RoadmapCategory.BUSINESS_PLAN: (
        "market research",
        "business model",
        "revenue",
        "pricing",
        "financial plan",
        "go-to-market",
        "marketing",
        "customer acquisition",
        "competitor",
        "funding",
        "pitch deck",
        "monetization",
    ),
    RoadmapCategory.FITNESS_WELLNESS: (
        "workout",
        "exercise",
        "strength training",
        "cardio",
        "recovery",
        "nutrition",
        "calories",
        "protein",
        "stretching",
        "run 5k",
        "marathon",
        "gym",
        "push day",
        "pull day",
        "sets",
        "reps",
    ),
    RoadmapCategory.LEARNING: (
        "learn ",
        "study ",
        "course",
        "tutorial",
        "fundamentals",
        "practice",
        "master ",
        "skill",
        "bootcamp",
        "certification",
        "roadmap to learn",
    ),
}

_DEFAULT_PLANNING_MODE: dict[RoadmapCategory, PlanningMode] = {
    RoadmapCategory.DAILY_ROUTINE: PlanningMode.RECURRING_CADENCE,
    RoadmapCategory.TRAVEL: PlanningMode.CHRONOLOGICAL,
    RoadmapCategory.ACADEMIC: PlanningMode.HYBRID,
    RoadmapCategory.SOFTWARE_PROJECT: PlanningMode.DEPENDENCY_DAG,
    RoadmapCategory.BUSINESS_PLAN: PlanningMode.MILESTONE_PHASED,
    RoadmapCategory.FITNESS_WELLNESS: PlanningMode.RECURRING_CADENCE,
    RoadmapCategory.LEARNING: PlanningMode.MILESTONE_PHASED,
    RoadmapCategory.GENERAL: PlanningMode.MILESTONE_PHASED,
}

_TIME_RE = re.compile(r"\b(?:[01]?\d|2[0-3]):[0-5]\d\b|\b\d{1,2}\s?(?:am|pm)\b", re.IGNORECASE)
_DEP_RE = re.compile(r"\b(?:depends on|after|before|prerequisite|blocked by|requires)\b", re.I)
_RECUR_RE = re.compile(r"\b(?:daily|weekly|every\s+(?:day|morning|evening|week|monday))\b", re.I)


@dataclass(frozen=True, slots=True)
class ClassificationDecision:
    category: RoadmapCategory
    planning_mode: PlanningMode
    confidence: str
    reasons: list[str] = field(default_factory=list)
    ambiguity_warnings: list[str] = field(default_factory=list)


def classify_roadmap_strategy(
    text: str,
    *,
    preferred_category: RoadmapCategory | None = None,
    preferred_planning_mode: PlanningMode | None = None,
) -> ClassificationDecision:
    """Deterministically infer the best category and planning mode from source content.

    Respects explicit user preferences when supplied and emits honest ambiguity warnings
    for sparse or mixed-intent inputs.
    """
    lowered = text.lower()
    scores: dict[RoadmapCategory, int] = {}
    matched_terms: dict[RoadmapCategory, list[str]] = {}

    for category, keywords in _CATEGORY_KEYWORDS.items():
        hits = [kw.strip() for kw in keywords if kw in lowered]
        if hits:
            scores[category] = len(hits)
            matched_terms[category] = hits[:4]

    reasons: list[str] = []
    warnings: list[str] = []

    if preferred_category is not None:
        selected_category = preferred_category
        reasons.append(f"Used explicit user category preference '{preferred_category.value}'.")
        confidence = "explicit"
    elif scores:
        ranked = sorted(scores.items(), key=lambda item: (-item[1], item[0].value))
        selected_category, top_score = ranked[0]
        hits_str = ", ".join(matched_terms[selected_category])
        reasons.append(f"Matched {selected_category.value} signals: {hits_str}.")
        if len(ranked) > 1 and ranked[1][1] == top_score:
            warnings.append(
                f"Source content blends signals for '{selected_category.value}' and "
                f"'{ranked[1][0].value}'; review the selected category."
            )
            confidence = "medium"
        else:
            confidence = "high" if top_score >= 3 else "medium"
    else:
        selected_category = RoadmapCategory.GENERAL
        confidence = "low"
        reasons.append("No specialized category signals detected; defaulted to 'general'.")
        warnings.append(
            "Input intent is broad or ambiguous; verify whether a more specific category fits."
        )

    if len(text.strip()) < 60:
        warnings.append(
            "Source input is very brief; review generated tasks and estimates carefully."
        )

    if preferred_planning_mode is not None:
        selected_mode = preferred_planning_mode
        reasons.append(
            f"Used explicit user planning mode preference '{preferred_planning_mode.value}'."
        )
    else:
        has_times = bool(_TIME_RE.search(text))
        has_deps = bool(_DEP_RE.search(text))
        has_recur = bool(_RECUR_RE.search(text))

        if selected_category == RoadmapCategory.TRAVEL:
            selected_mode = PlanningMode.CHRONOLOGICAL
        elif has_deps and has_times:
            selected_mode = PlanningMode.HYBRID
        elif has_deps and selected_category in {
            RoadmapCategory.ACADEMIC,
            RoadmapCategory.SOFTWARE_PROJECT,
        }:
            selected_mode = (
                PlanningMode.DEPENDENCY_DAG
                if selected_category == RoadmapCategory.SOFTWARE_PROJECT
                else PlanningMode.HYBRID
            )
        elif has_recur and selected_category in {
            RoadmapCategory.DAILY_ROUTINE,
            RoadmapCategory.FITNESS_WELLNESS,
        }:
            selected_mode = PlanningMode.RECURRING_CADENCE
        elif has_times and selected_category == RoadmapCategory.DAILY_ROUTINE:
            selected_mode = PlanningMode.CHRONOLOGICAL
        else:
            selected_mode = _DEFAULT_PLANNING_MODE[selected_category]
        reasons.append(
            f"Selected planning_mode '{selected_mode.value}' for category "
            f"'{selected_category.value}'."
        )

    return ClassificationDecision(
        category=selected_category,
        planning_mode=selected_mode,
        confidence=confidence,
        reasons=reasons,
        ambiguity_warnings=warnings,
    )
