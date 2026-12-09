from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request
from sqlalchemy.orm import selectinload
from app.extensions import db
from app.middleware.auth import get_current_user, roles_required
from app.models import (
    Club,
    ClubHeadProfile,
    ClubRequirement,
    RecommendationFeedback,
    RecommendationHistory,
    RecommendationResult,
    StudentProfile,
    StudentSkill,
    User,
)
from app.services.recommendation_service import (
    get_matching_opportunities_for_student,
    recommender_engine,
)
from app.services.skill_gap_service import analyze_skill_gap

recommendations_bp = Blueprint("recommendations", __name__)


def _optional_student() -> StudentProfile | None:
    try:
        verify_jwt_in_request(optional=True)
        ident = get_jwt_identity()
        if not ident:
            return None
        user = db.session.get(User, int(ident))
        if not user or user.role != "student":
            return None
        return (
            StudentProfile.query.options(
                selectinload(StudentProfile.skills).selectinload(StudentSkill.skill),
                selectinload(StudentProfile.certificates),
                selectinload(StudentProfile.availabilities),
            )
            .filter_by(user_id=user.id)
            .first()
        )
    except Exception:
        return None


def _load_approved_clubs() -> list[Club]:
    return (
        Club.query.options(
            selectinload(Club.requirements).selectinload(ClubRequirement.skill),
            selectinload(Club.positions),
            selectinload(Club.club_head).selectinload(ClubHeadProfile.user),
        )
        .filter_by(approval_status="Approved")
        .all()
    )


@recommendations_bp.get("")
@roles_required("student")
def get_recommendations():
    user = get_current_user()
    student = (
        StudentProfile.query.options(
            selectinload(StudentProfile.skills).selectinload(StudentSkill.skill),
            selectinload(StudentProfile.certificates),
            selectinload(StudentProfile.availabilities),
        )
        .filter_by(user_id=user.id)
        .first()
        or user.student_profile
    )
    clubs = _load_approved_clubs()
    results = recommender_engine.recommend_for_student(student, clubs, persist=True)
    opportunities = get_matching_opportunities_for_student(student, limit=6)
    return jsonify(
        {
            "recommendations": results,
            "recommended_opportunities": opportunities,
            "profile_completion": student.completion_percentage(),
            "engine_type": "transparent_rule_based",
        }
    ), 200


@recommendations_bp.post("/match")
def interactive_match_recommendations():
    """Calculate deterministic rule-based club recommendations from a profile payload."""
    student = _optional_student()
    payload = request.get_json(silent=True) or {}
    clubs = _load_approved_clubs()
    save_history = bool(payload.get("save_history", True)) and student is not None

    results = recommender_engine.score_custom_profile(
        profile_input=payload,
        clubs=clubs,
        student=student,
        save_history=save_history,
    )
    return jsonify(
        {
            "recommendations": results,
            "engine_type": "transparent_rule_based",
            "saved_to_history": save_history,
        }
    ), 200


@recommendations_bp.get("/history")
@roles_required("student")
def get_recommendation_history():
    user = get_current_user()
    rows = (
        RecommendationHistory.query.filter_by(student_profile_id=user.student_profile.id)
        .order_by(RecommendationHistory.created_at.desc())
        .limit(20)
        .all()
    )
    return jsonify({"history": [r.to_dict() for r in rows]}), 200


@recommendations_bp.get("/<int:club_id>")
@roles_required("student")
def get_club_recommendation(club_id: int):
    user = get_current_user()
    student = user.student_profile
    club = db.session.get(Club, club_id)
    if not club or club.approval_status != "Approved":
        return jsonify({"error": "Club not found"}), 404

    recommendation = recommender_engine.score_club(student, club)
    skill_gap = analyze_skill_gap(student, club)
    return jsonify({"recommendation": recommendation, "skill_gap": skill_gap}), 200


@recommendations_bp.post("/feedback")
@roles_required("student")
def submit_recommendation_feedback():
    user = get_current_user()
    student = user.student_profile
    payload = request.get_json(silent=True) or {}

    club_id = payload.get("club_id")
    rating = payload.get("rating")
    if not club_id or rating is None:
        return jsonify({"error": "club_id and rating (1-5) are required"}), 400
    try:
        rating_int = int(rating)
        if not 1 <= rating_int <= 5:
            raise ValueError()
    except (TypeError, ValueError):
        return jsonify({"error": "rating must be an integer between 1 and 5"}), 400

    if not db.session.get(Club, club_id):
        return jsonify({"error": "Club not found"}), 404
    latest_result = (
        RecommendationResult.query.filter_by(student_profile_id=student.id, club_id=club_id)
        .order_by(RecommendationResult.computed_at.desc())
        .first()
    )

    fb = RecommendationFeedback(
        student_profile_id=student.id,
        club_id=club_id,
        recommendation_result_id=latest_result.id if latest_result else None,
        rating=rating_int,
        is_helpful=bool(payload.get("is_helpful", rating_int >= 3)),
        comment=(payload.get("comment") or "").strip() or None,
    )
    db.session.add(fb)
    db.session.commit()
    return jsonify({"message": "Feedback recorded", "feedback": fb.to_dict()}), 201
