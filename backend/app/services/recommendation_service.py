from abc import ABC, abstractmethod
from datetime import datetime, timezone
from app.extensions import db
from app.models import (
    Club,
    Opportunity,
    PROFICIENCY_RANK,
    RecommendationHistory,
    RecommendationResult,
    StudentProfile,
)


class BaseRecommender(ABC):
    """Extensible recommender interface so an ML model can be plugged in later."""

    @abstractmethod
    def score_club(self, student: StudentProfile, club: Club) -> dict:
        raise NotImplementedError

    @abstractmethod
    def recommend_for_student(
        self, student: StudentProfile, clubs: list[Club], persist: bool = True
    ) -> list[dict]:
        raise NotImplementedError


_SKILL_SYNONYMS: dict[str, set[str]] = {
    "python": {"python", "py", "django", "flask", "fastapi"},
    "machine learning": {"machine learning", "ml", "scikit-learn", "ai/ml", "artificial intelligence"},
    "deep learning": {"deep learning", "dl", "neural networks", "pytorch", "tensorflow", "artificial intelligence"},
    "data analysis": {"data analysis", "data science", "pandas", "numpy", "analytics", "statistics", "power bi"},
    "javascript": {"javascript", "js", "node", "nodejs", "typescript"},
    "react": {"react", "reactjs", "frontend", "web development"},
    "sql": {"sql", "mysql", "postgresql", "database", "databases"},
    "robotics": {"robotics", "robot", "mechatronics", "automation"},
    "arduino & embedded": {"arduino", "embedded", "iot", "microcontroller", "hardware"},
    "ui/ux design": {"ui/ux", "ui/ux design", "figma", "design", "product design"},
    "public speaking": {"public speaking", "communication", "presentation", "pitching", "debate"},
    "team coordination": {"team coordination", "teamwork", "leadership", "collaboration"},
    "event management": {"event management", "event production", "organizing", "coordination"},
    "product strategy": {"product strategy", "product management", "startup", "entrepreneurship", "business"},
}


def _norm(value: str) -> str:
    return (value or "").strip().lower()


def _tokenize(text: str) -> set[str]:
    cleaned = "".join(ch if ch.isalnum() else " " for ch in (text or "").lower())
    return {t for t in cleaned.split() if len(t) >= 2}


class RuleBasedRecommender(BaseRecommender):
    """
    Deterministic transparent rule-based recommendation engine.
    Weights:
      - Skill matching: 40%
      - Interest & career-goal matching: 25%
      - Experience level: 15%
      - Previous participation / activities: 10%
      - Availability: 10%
    """

    WEIGHTS = {
        "skill": 40.0,
        "interest": 25.0,
        "experience": 15.0,
        "participation": 10.0,
        "availability": 10.0,
    }

    @staticmethod
    def _norm(value: str) -> str:
        return _norm(value)

    def _check_eligibility(self, student: StudentProfile, club: Club) -> tuple[bool, str]:
        dept_rules = [self._norm(d) for d in (club.department_eligibility or []) if d]
        year_rules = [self._norm(y) for y in (club.academic_eligibility or []) if y]

        if dept_rules and "all" not in dept_rules:
            student_dept = self._norm(student.department)
            if not student_dept:
                return (
                    False,
                    f"Department required ({', '.join(club.department_eligibility)}) — update your profile.",
                )
            if student_dept not in dept_rules:
                return (
                    False,
                    f"Restricted to departments: {', '.join(club.department_eligibility)}.",
                )

        if year_rules and "all" not in year_rules:
            student_year = self._norm(student.academic_year)
            if not student_year:
                return (
                    False,
                    f"Academic year required ({', '.join(club.academic_eligibility)}) — update your profile.",
                )
            if student_year not in year_rules:
                return (
                    False,
                    f"Restricted to academic years: {', '.join(club.academic_eligibility)}.",
                )

        return True, "Eligible"

    def _match_skill_name(self, req_skill_name: str, student_skill_names: set[str]) -> bool:
        req_low = self._norm(req_skill_name)
        if req_low in student_skill_names:
            return True
        aliases = _SKILL_SYNONYMS.get(req_low, set())
        if aliases & student_skill_names:
            return True
        req_tokens = _tokenize(req_low)
        for s_name in student_skill_names:
            if req_low in s_name or s_name in req_low:
                return True
            if req_tokens and len(req_tokens & _tokenize(s_name)) >= max(1, len(req_tokens)):
                return True
        return False

    def _compute_skill_score(
        self, student: StudentProfile, club: Club
    ) -> tuple[float, list[dict], list[dict]]:
        requirements = club.requirements or []
        if not requirements:
            has_any_skill = bool(
                (student.skills and len(student.skills) > 0)
                or (getattr(student, "non_technical_skills", None) and len(student.non_technical_skills) > 0)
            )
            return (24.0 if has_any_skill else 0.0), [], []

        student_skill_map = {
            ss.skill_id: ss
            for ss in (student.skills or [])
            if ss.skill_id is not None and ss.skill is not None
        }
        non_tech_names = {
            self._norm(s) for s in (getattr(student, "non_technical_skills", None) or []) if self._norm(s)
        }
        all_student_skill_names = {
            self._norm(ss.skill.name)
            for ss in (student.skills or [])
            if ss.skill is not None
        } | non_tech_names

        total_weight = sum(max(0.1, float(req.weight_importance or 1.0)) for req in requirements)
        earned_weight = 0.0
        matching_skills: list[dict] = []
        missing_skills: list[dict] = []

        for req in requirements:
            if req.skill is None:
                continue
            req_weight = max(0.1, float(req.weight_importance or 1.0))
            req_rank = PROFICIENCY_RANK.get(req.required_proficiency, 1)
            student_skill = student_skill_map.get(req.skill_id)

            if student_skill is not None:
                stu_rank = PROFICIENCY_RANK.get(student_skill.proficiency, 1)
                if stu_rank >= req_rank:
                    factor = 1.0
                elif stu_rank == req_rank - 1:
                    factor = 0.65
                else:
                    factor = 0.35
                earned_weight += req_weight * factor
                matching_skills.append(
                    {
                        "skill_id": req.skill_id,
                        "skill_name": req.skill.name,
                        "student_proficiency": student_skill.proficiency,
                        "required_proficiency": req.required_proficiency,
                        "meets_requirement": stu_rank >= req_rank,
                    }
                )
            elif self._match_skill_name(req.skill.name, all_student_skill_names):
                earned_weight += req_weight * 0.75
                matching_skills.append(
                    {
                        "skill_id": req.skill_id,
                        "skill_name": req.skill.name,
                        "student_proficiency": "Intermediate",
                        "required_proficiency": req.required_proficiency,
                        "meets_requirement": True,
                    }
                )
            else:
                missing_skills.append(
                    {
                        "skill_id": req.skill_id,
                        "skill_name": req.skill.name,
                        "required_proficiency": req.required_proficiency,
                        "is_mandatory": bool(req.is_mandatory),
                        "learning_resources": req.learning_resources or [],
                    }
                )

        if total_weight <= 0:
            return 0.0, matching_skills, missing_skills
        ratio = min(1.0, earned_weight / total_weight)
        return round(ratio * self.WEIGHTS["skill"], 2), matching_skills, missing_skills

    def _compute_interest_score(
        self, student: StudentProfile, club: Club
    ) -> tuple[float, list[str]]:
        student_tokens = (
            {self._norm(i) for i in (student.interests or []) if self._norm(i)}
            | {self._norm(c) for c in (student.preferred_categories or []) if self._norm(c)}
            | {self._norm(h) for h in (getattr(student, "hobbies", None) or []) if self._norm(h)}
            | {self._norm(a) for a in (getattr(student, "preferred_activities", None) or []) if self._norm(a)}
        )
        career_goal_tokens = _tokenize(getattr(student, "career_goals", None) or "")

        if not student_tokens and not career_goal_tokens:
            return 0.0, []

        club_tokens = {self._norm(i) for i in (club.interests or []) if self._norm(i)}
        if club.category:
            club_tokens.add(self._norm(club.category))
        club_text_tokens = _tokenize(
            f"{club.name} {club.category} {club.description} {' '.join(club.activities or [])} {' '.join(club.interests or [])}"
        )

        if not club_tokens and not club_text_tokens:
            return 0.0, []

        exact_matched = sorted(student_tokens.intersection(club_tokens))
        # Also detect semantic token overlap across interests, hobbies, career goals & club profile
        student_word_tokens = set(career_goal_tokens)
        for tok in student_tokens:
            student_word_tokens |= _tokenize(tok)
        word_overlap = sorted(student_word_tokens.intersection(club_text_tokens))

        combined_matched = list(dict.fromkeys([m.title() for m in exact_matched]))
        if not combined_matched and word_overlap:
            combined_matched = [w.title() for w in word_overlap[:3]]

        cat_match = self._norm(club.category) in student_tokens or any(
            self._norm(club.category) in t or t in self._norm(club.category)
            for t in student_tokens
        )
        coverage = len(exact_matched) / max(1, min(len(club_tokens), 3))
        semantic_boost = min(0.55, len(word_overlap) * 0.18)
        ratio = min(
            1.0,
            max(coverage, semantic_boost) + (0.25 if cat_match and coverage < 1.0 else 0.0),
        )
        return round(ratio * self.WEIGHTS["interest"], 2), combined_matched

    def _compute_experience_score(self, student: StudentProfile, club: Club) -> float:
        level_map = {"Beginner": 1, "Intermediate": 2, "Advanced": 3, "All": 1}
        club_req_level = level_map.get(club.experience_level or "All", 1)

        ranks = [PROFICIENCY_RANK.get(s.proficiency, 1) for s in (student.skills or [])]
        avg_skill_rank = (sum(ranks) / len(ranks)) if ranks else 0.0
        verified_certs = sum(
            1 for c in (student.certificates or []) if c.verification_status == "Verified"
        )
        projects_count = len(student.projects or [])
        has_prev_exp = bool((student.previous_experience or "").strip())
        declared_exp = level_map.get(getattr(student, "experience_level", None) or "", 0)

        if (
            avg_skill_rank == 0
            and projects_count == 0
            and not has_prev_exp
            and verified_certs == 0
            and declared_exp == 0
        ):
            return self.WEIGHTS["experience"] if club.is_beginner_friendly else 3.0

        estimated_level = min(
            3.0,
            max(
                float(declared_exp or 1.0),
                avg_skill_rank
                + (0.3 if projects_count >= 2 else 0.0)
                + (0.3 if verified_certs >= 1 else 0.0),
            ),
        )
        if club.is_beginner_friendly or estimated_level >= club_req_level:
            return self.WEIGHTS["experience"]
        diff = club_req_level - estimated_level
        return round(max(0.25, 1.0 - 0.35 * diff) * self.WEIGHTS["experience"], 2)

    def _compute_participation_score(self, student: StudentProfile, club: Club | None = None) -> float:
        projects_count = len(student.projects or [])
        verified_certs = sum(
            1 for c in (student.certificates or []) if c.verification_status == "Verified"
        )
        has_prev_exp = bool((student.previous_experience or "").strip())
        has_links = bool((student.github_url or "").strip() or (student.portfolio_url or "").strip())
        pref_acts = {
            self._norm(a) for a in (getattr(student, "preferred_activities", None) or []) if self._norm(a)
        }
        club_acts = {self._norm(a) for a in ((club.activities or []) if club else []) if self._norm(a)}

        points = 0.0
        if projects_count >= 2:
            points += 4.0
        elif projects_count == 1:
            points += 2.5
        if verified_certs >= 1:
            points += 3.0
        if has_prev_exp:
            points += 2.0
        if has_links:
            points += 1.0
        if pref_acts and club_acts:
            act_tokens = set().union(*(_tokenize(a) for a in pref_acts))
            club_act_tokens = set().union(*(_tokenize(a) for a in club_acts))
            if act_tokens & club_act_tokens:
                points += 5.0
        career_tokens = _tokenize(getattr(student, "career_goals", None) or "")
        if career_tokens and club is not None:
            club_goal_tokens = _tokenize(f"{club.name} {club.category} {club.description}")
            if len(career_tokens & club_goal_tokens) >= 1:
                points += 3.0
        return round(min(self.WEIGHTS["participation"], points), 2)

    def _compute_availability_score(self, student: StudentProfile, club: Club) -> float:
        declared_hours = int(student.weekly_availability_hours or 0)
        slot_hours = sum(int(a.hours_per_week or 0) for a in (student.availabilities or []))
        effective_hours = max(declared_hours, slot_hours)
        expected = max(1, int(club.expected_hours_per_week or 4))

        if effective_hours <= 0:
            return 0.0
        if effective_hours >= expected:
            return self.WEIGHTS["availability"]
        ratio = effective_hours / expected
        return round(ratio * self.WEIGHTS["availability"], 2)

    def _build_explanation(
        self,
        club: Club,
        matching_skills: list[dict],
        missing_skills: list[dict],
        matching_interests: list[str],
        is_eligible: bool,
        eligibility_reason: str,
        availability_score: float,
    ) -> str:
        parts: list[str] = []
        if matching_skills:
            names = ", ".join(s["skill_name"] for s in matching_skills[:3])
            parts.append(f"Your skills in {names} align with {club.name}'s requirements")
        if matching_interests:
            parts.append(f"your interests ({', '.join(matching_interests[:3])}) match the club focus")
        if not parts:
            if club.is_beginner_friendly:
                parts.append(f"{club.name} is beginner-friendly and welcomes newcomers")
            else:
                parts.append(f"{club.name} requires foundational skills you can build toward")

        sentence = "; ".join(parts) + "."
        if missing_skills:
            missing_names = ", ".join(m["skill_name"] for m in missing_skills[:3])
            sentence += f" Developing {missing_names} would further strengthen your fit."
        if availability_score == 0:
            sentence += " Add your weekly availability hours for a more accurate schedule match."
        if not is_eligible:
            sentence += f" Note: {eligibility_reason}"
        return sentence

    def score_club(self, student: StudentProfile, club: Club) -> dict:
        is_eligible, eligibility_reason = self._check_eligibility(student, club)
        skill_score, matching_skills, missing_skills = self._compute_skill_score(student, club)
        interest_score, matching_interests = self._compute_interest_score(student, club)
        experience_score = self._compute_experience_score(student, club)
        participation_score = self._compute_participation_score(student, club)
        availability_score = self._compute_availability_score(student, club)

        raw_total = round(
            skill_score + interest_score + experience_score + participation_score + availability_score,
            1,
        )
        total_score = min(raw_total, 49.0) if not is_eligible else min(100.0, raw_total)

        explanation = self._build_explanation(
            club,
            matching_skills,
            missing_skills,
            matching_interests,
            is_eligible,
            eligibility_reason,
            availability_score,
        )

        club_dict = club.to_dict(include_details=True)
        return {
            "club_id": club.id,
            "club": club_dict,
            "total_score": total_score,
            "match_percentage": int(round(total_score)),
            "engine_type": "transparent_rule_based",
            "breakdown": {
                "skill_score": skill_score,
                "interest_score": interest_score,
                "experience_score": experience_score,
                "participation_score": participation_score,
                "availability_score": availability_score,
            },
            "matching_skills": matching_skills,
            "missing_skills": missing_skills,
            "matching_interests": matching_interests,
            "is_eligible": is_eligible,
            "eligibility_reason": eligibility_reason,
            "explanation": explanation,
        }

    def score_custom_profile(
        self,
        profile_input: dict,
        clubs: list[Club],
        student: StudentProfile | None = None,
        save_history: bool = True,
    ) -> list[dict]:
        """Score clubs deterministically from interactive recommendation form inputs."""
        tech_skills = [str(s).strip() for s in (profile_input.get("technical_skills") or []) if str(s).strip()]
        non_tech_skills = [str(s).strip() for s in (profile_input.get("non_technical_skills") or []) if str(s).strip()]
        interests = [str(s).strip() for s in (profile_input.get("interests") or []) if str(s).strip()]
        hobbies = [str(s).strip() for s in (profile_input.get("hobbies") or []) if str(s).strip()]
        activities = [str(s).strip() for s in (profile_input.get("preferred_activities") or []) if str(s).strip()]
        department = (profile_input.get("department") or (student.department if student else "") or "").strip()
        academic_year = (profile_input.get("academic_year") or (student.academic_year if student else "") or "").strip()
        experience_level = (profile_input.get("experience_level") or (student.experience_level if student else "Beginner") or "Beginner").strip()
        career_goals = (profile_input.get("career_goals") or (student.career_goals if student else "") or "").strip()
        weekly_hours = int(profile_input.get("weekly_availability_hours") or (student.weekly_availability_hours if student else 4) or 4)

        class _VirtualSkillDef:
            def __init__(self, name: str):
                self.name = name

        class _VirtualStudentSkill:
            def __init__(self, name: str, proficiency: str):
                self.skill_id = None
                self.skill = _VirtualSkillDef(name)
                self.proficiency = proficiency

        class _VirtualProfile:
            pass

        vp = _VirtualProfile()
        vp.department = department
        vp.academic_year = academic_year
        vp.experience_level = experience_level
        vp.career_goals = career_goals
        vp.weekly_availability_hours = weekly_hours
        vp.interests = list(dict.fromkeys(interests))
        vp.preferred_categories = interests
        vp.hobbies = hobbies
        vp.non_technical_skills = non_tech_skills
        vp.preferred_activities = activities
        vp.availabilities = student.availabilities if student else []
        vp.projects = student.projects if student else []
        vp.certificates = student.certificates if student else []
        vp.previous_experience = student.previous_experience if student else ""
        vp.github_url = student.github_url if student else ""
        vp.portfolio_url = student.portfolio_url if student else ""

        # Merge stored StudentSkills + submitted technical_skills cleanly
        existing_by_name = {
            _norm(ss.skill.name): ss
            for ss in ((student.skills or []) if student else [])
            if ss.skill is not None
        }
        v_skills = list(existing_by_name.values())
        default_prof = experience_level if experience_level in PROFICIENCY_RANK else "Intermediate"
        for t in tech_skills:
            if _norm(t) not in existing_by_name:
                v_skills.append(_VirtualStudentSkill(t, default_prof))
        vp.skills = v_skills

        # Override _compute_skill_score cleanly to honor virtual + real skill names
        results = []
        for club in clubs:
            is_eligible, eligibility_reason = self._check_eligibility(vp, club)  # type: ignore[arg-type]
            skill_score, matching_skills, missing_skills = self._score_virtual_skills(vp, club)
            interest_score, matching_interests = self._compute_interest_score(vp, club)  # type: ignore[arg-type]
            experience_score = self._compute_experience_score(vp, club)  # type: ignore[arg-type]
            participation_score = self._compute_participation_score(vp, club)  # type: ignore[arg-type]
            availability_score = self._compute_availability_score(vp, club)  # type: ignore[arg-type]

            raw_total = round(
                skill_score + interest_score + experience_score + participation_score + availability_score,
                1,
            )
            total_score = min(raw_total, 49.0) if not is_eligible else min(100.0, raw_total)
            explanation = self._build_explanation(
                club,
                matching_skills,
                missing_skills,
                matching_interests,
                is_eligible,
                eligibility_reason,
                availability_score,
            )
            results.append(
                {
                    "club_id": club.id,
                    "club": club.to_dict(include_details=True),
                    "total_score": total_score,
                    "match_percentage": int(round(total_score)),
                    "engine_type": "transparent_rule_based",
                    "breakdown": {
                        "skill_score": skill_score,
                        "interest_score": interest_score,
                        "experience_score": experience_score,
                        "participation_score": participation_score,
                        "availability_score": availability_score,
                    },
                    "matching_skills": matching_skills,
                    "missing_skills": missing_skills,
                    "matching_interests": matching_interests,
                    "is_eligible": is_eligible,
                    "eligibility_reason": eligibility_reason,
                    "explanation": explanation,
                }
            )

        results.sort(
            key=lambda r: (
                1 if r["is_eligible"] else 0,
                1 if r["club"]["status"] == "Open" else 0,
                r["total_score"],
            ),
            reverse=True,
        )

        if save_history and student is not None:
            snapshot = {
                "technical_skills": tech_skills,
                "non_technical_skills": non_tech_skills,
                "interests": interests,
                "hobbies": hobbies,
                "department": department,
                "academic_year": academic_year,
                "experience_level": experience_level,
                "career_goals": career_goals,
                "preferred_activities": activities,
            }
            top_summary = [
                {
                    "club_id": r["club_id"],
                    "club_name": r["club"]["name"],
                    "category": r["club"]["category"],
                    "match_percentage": r["match_percentage"],
                    "explanation": r["explanation"],
                }
                for r in results[:5]
            ]
            db.session.add(
                RecommendationHistory(
                    student_profile_id=student.id,
                    profile_snapshot=snapshot,
                    top_recommendations=top_summary,
                )
            )
            db.session.commit()

        return results

    def _score_virtual_skills(self, vp, club: Club) -> tuple[float, list[dict], list[dict]]:
        requirements = club.requirements or []
        if not requirements:
            has_any = bool(vp.skills or vp.non_technical_skills)
            return (24.0 if has_any else 0.0), [], []

        by_name = {self._norm(s.skill.name): s for s in (vp.skills or []) if s.skill is not None}
        all_names = set(by_name.keys()) | {
            self._norm(s) for s in (vp.non_technical_skills or []) if self._norm(s)
        }

        total_weight = sum(max(0.1, float(req.weight_importance or 1.0)) for req in requirements)
        earned_weight = 0.0
        matching_skills: list[dict] = []
        missing_skills: list[dict] = []

        for req in requirements:
            if req.skill is None:
                continue
            req_weight = max(0.1, float(req.weight_importance or 1.0))
            req_rank = PROFICIENCY_RANK.get(req.required_proficiency, 1)
            req_low = self._norm(req.skill.name)
            matched_obj = by_name.get(req_low)

            if matched_obj is not None:
                stu_rank = PROFICIENCY_RANK.get(matched_obj.proficiency, 1)
                factor = 1.0 if stu_rank >= req_rank else (0.65 if stu_rank == req_rank - 1 else 0.35)
                earned_weight += req_weight * factor
                matching_skills.append(
                    {
                        "skill_id": req.skill_id,
                        "skill_name": req.skill.name,
                        "student_proficiency": matched_obj.proficiency,
                        "required_proficiency": req.required_proficiency,
                        "meets_requirement": stu_rank >= req_rank,
                    }
                )
            elif self._match_skill_name(req.skill.name, all_names):
                earned_weight += req_weight * 0.85
                matching_skills.append(
                    {
                        "skill_id": req.skill_id,
                        "skill_name": req.skill.name,
                        "student_proficiency": vp.experience_level or "Intermediate",
                        "required_proficiency": req.required_proficiency,
                        "meets_requirement": True,
                    }
                )
            else:
                missing_skills.append(
                    {
                        "skill_id": req.skill_id,
                        "skill_name": req.skill.name,
                        "required_proficiency": req.required_proficiency,
                        "is_mandatory": bool(req.is_mandatory),
                        "learning_resources": req.learning_resources or [],
                    }
                )

        if total_weight <= 0:
            return 0.0, matching_skills, missing_skills
        ratio = min(1.0, earned_weight / total_weight)
        return round(ratio * self.WEIGHTS["skill"], 2), matching_skills, missing_skills

    def recommend_for_student(
        self, student: StudentProfile, clubs: list[Club], persist: bool = True
    ) -> list[dict]:
        results = [self.score_club(student, club) for club in clubs]
        results.sort(
            key=lambda r: (
                1 if r["is_eligible"] else 0,
                1 if r["club"]["status"] == "Open" else 0,
                r["total_score"],
            ),
            reverse=True,
        )

        if persist and results:
            now = datetime.now(timezone.utc).replace(tzinfo=None)
            existing_map = {
                r.club_id: r
                for r in RecommendationResult.query.filter_by(student_profile_id=student.id).all()
            }
            for item in results:
                existing = existing_map.get(item["club_id"])
                if not existing:
                    existing = RecommendationResult(
                        student_profile_id=student.id,
                        club_id=item["club_id"],
                    )
                    db.session.add(existing)
                existing.total_score = item["total_score"]
                existing.skill_score = item["breakdown"]["skill_score"]
                existing.interest_score = item["breakdown"]["interest_score"]
                existing.experience_score = item["breakdown"]["experience_score"]
                existing.participation_score = item["breakdown"]["participation_score"]
                existing.availability_score = item["breakdown"]["availability_score"]
                existing.matching_skills = item["matching_skills"]
                existing.missing_skills = item["missing_skills"]
                existing.matching_interests = item["matching_interests"]
                existing.is_eligible = item["is_eligible"]
                existing.eligibility_reason = item["eligibility_reason"]
                existing.explanation = item["explanation"]
                existing.computed_at = now
            db.session.commit()

        return results


recommender_engine = RuleBasedRecommender()


_STOP_TOKENS = {
    "and",
    "the",
    "for",
    "with",
    "from",
    "into",
    "of",
    "in",
    "on",
    "to",
    "by",
    "all",
    "skills",
    "events",
}


def _extract_tokens(text: str) -> set[str]:
    cleaned = "".join(ch if ch.isalnum() else " " for ch in (text or "").lower())
    return {t for t in cleaned.split() if len(t) >= 3 and t not in _STOP_TOKENS}


def score_opportunity_for_student(student: StudentProfile, opp: Opportunity) -> tuple[int, list[str]]:
    student_skills = [s.skill.name for s in (student.skills or []) if s.skill is not None]
    student_skill_tokens = set()
    for sk in student_skills:
        student_skill_tokens |= _extract_tokens(sk)

    interest_terms = [str(i).strip() for i in (student.interests or []) if str(i).strip()]
    pref_cats = [str(c).strip() for c in (student.preferred_categories or []) if str(c).strip()]
    dept = (student.department or "").strip()

    interest_lower = {i.lower() for i in interest_terms + pref_cats}
    interest_tokens = set()
    for term in interest_terms + pref_cats + ([dept] if dept else []):
        interest_tokens |= _extract_tokens(term)

    req_skills = [str(s).strip() for s in (opp.required_skills or []) if str(s).strip()]
    req_skills_lower = {s.lower() for s in req_skills}
    opp_skill_tokens = set()
    for rs in req_skills:
        opp_skill_tokens |= _extract_tokens(rs)

    opp_text_tokens = _extract_tokens(
        f"{opp.title} {opp.category} {opp.description} {opp.eligibility}"
    )

    score = 0
    reasons: list[str] = []

    exact_skills = [s for s in student_skills if s.lower() in req_skills_lower]
    if exact_skills:
        score += len(exact_skills) * 30
        reasons.append(f"Skills: {', '.join(exact_skills[:3])}")

    token_skill_hits = sorted(student_skill_tokens.intersection(opp_skill_tokens | opp_text_tokens))
    if token_skill_hits and not exact_skills:
        score += min(35, len(token_skill_hits) * 15)
        reasons.append(f"Related skill: {', '.join(token_skill_hits[:3])}")

    cat_lower = (opp.category or "").lower()
    if any(term in cat_lower or cat_lower in term for term in interest_lower):
        score += 25
        reasons.append(f"Category interest: {opp.category}")

    interest_hits = sorted(interest_tokens.intersection(opp_text_tokens | opp_skill_tokens))
    if interest_hits:
        score += min(30, len(interest_hits) * 12)
        reasons.append(f"Matches interest/domain: {', '.join(interest_hits[:3])}")

    if dept and dept.lower() in f"{opp.title} {opp.description} {opp.eligibility}".lower():
        score += 20
        reasons.append(f"Department fit: {dept}")

    return min(100, score), reasons


def get_matching_opportunities_for_student(
    student: StudentProfile,
    limit: int = 12,
    saved_ids: set[int] | None = None,
    applied_map: dict[int, str] | None = None,
    opportunities: list[Opportunity] | None = None,
) -> list[dict]:
    opps = (
        opportunities
        if opportunities is not None
        else Opportunity.query.filter_by(is_approved=True).all()
    )
    scored = []
    for opp in opps:
        if opp.is_expired:
            continue
        score, reasons = score_opportunity_for_student(student, opp)
        if score > 0:
            app_status = applied_map.get(opp.id) if applied_map else None
            data = opp.to_dict(
                is_saved=(opp.id in saved_ids) if saved_ids else False,
                application_status=app_status,
                has_applied=app_status is not None,
            )
            data["match_score"] = score
            data["matched_reasons"] = reasons
            scored.append((score, opp.registration_deadline, data))
    scored.sort(key=lambda pair: (-pair[0], pair[1]))
    return [item[2] for item in scored[:limit]]


def email_matching_opportunities_to_student(student: StudentProfile, limit: int = 5) -> tuple[bool, str, int]:
    from app.services.email_service import send_email

    if not student or not student.user or not student.user.email:
        return False, "No student email found", 0

    matches = get_matching_opportunities_for_student(student, limit=limit)
    if not matches:
        return False, "No matching external opportunities found for your current skills/interests", 0

    lines = [
        f"Hello {student.user.full_name},",
        "",
        "Based on your skills and interests on Club Connect, here are recommended out-of-college career & event opportunities for you:",
        "",
    ]
    for idx, opp in enumerate(matches, start=1):
        reasons = "; ".join(opp.get("matched_reasons") or [])
        lines.append(f"{idx}. {opp['title']} ({opp['category']})")
        lines.append(
            f"   Organizer: {opp['organizer']} | Mode: {opp['mode']} | Location: {opp.get('location') or 'External / Online'}"
        )
        lines.append(
            f"   Deadline: {opp['registration_deadline']} | Why it matches: {reasons}"
        )
        if opp.get("registration_link"):
            lines.append(f"   Link: {opp['registration_link']}")
        lines.append("")
    lines.append("Log in to Club Connect -> Opportunities to save or apply for these events.")

    sent, status = send_email(
        student.user.email,
        f"Club Connect: {len(matches)} Recommended Out-of-College Opportunities for You",
        "\n".join(lines),
    )
    return sent, status, len(matches)
