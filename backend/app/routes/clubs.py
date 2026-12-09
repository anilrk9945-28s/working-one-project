from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request
from sqlalchemy import func
from sqlalchemy.orm import selectinload
from app.extensions import db
from app.middleware.auth import get_client_ip, get_current_user, roles_required, user_owns_club
from app.models import (
    Application,
    Club,
    ClubHeadProfile,
    ClubPosition,
    ClubRequirement,
    PROFICIENCY_LEVELS,
    Skill,
    User,
)
from app.services.audit_service import log_audit
from app.services.club_leader_service import assign_manual_leader_email
from app.services.email_service import send_email
from app.services.notification_service import notify_admins
from app.services.recommendation_service import recommender_engine
from app.services.skill_gap_service import analyze_skill_gap
from app.utils.validators import parse_iso_date, slugify

clubs_bp = Blueprint("clubs", __name__)


def _optional_current_user() -> User | None:
    try:
        verify_jwt_in_request(optional=True)
        ident = get_jwt_identity()
        return db.session.get(User, int(ident)) if ident else None
    except Exception:
        return None


def _sync_club_requirements(club: Club, requirements_payload: list) -> None:
    ClubRequirement.query.filter_by(club_id=club.id).delete()
    seen_skill_ids = set()
    for item in requirements_payload:
        if not isinstance(item, dict):
            continue
        skill = None
        if item.get("skill_id"):
            skill = Skill.query.get(item["skill_id"])
        elif item.get("skill_name"):
            name = str(item["skill_name"]).strip()
            skill = Skill.query.filter(Skill.name.ilike(name)).first()
            if not skill and len(name) >= 2:
                skill = Skill(name=name, slug=slugify(name), category="Technical")
                db.session.add(skill)
                db.session.flush()
        if not skill or skill.id in seen_skill_ids:
            continue
        seen_skill_ids.add(skill.id)
        prof = item.get("required_proficiency") or "Beginner"
        if prof not in PROFICIENCY_LEVELS:
            prof = "Beginner"
        db.session.add(
            ClubRequirement(
                club_id=club.id,
                skill_id=skill.id,
                required_proficiency=prof,
                weight_importance=float(item.get("weight_importance") or 1.0),
                is_mandatory=bool(item.get("is_mandatory", False)),
                learning_resources=item.get("learning_resources") or [],
            )
        )


@clubs_bp.get("")
def list_clubs():
    user = _optional_current_user()
    query = Club.query.options(
        selectinload(Club.requirements).selectinload(ClubRequirement.skill),
        selectinload(Club.positions),
        selectinload(Club.club_head).selectinload(ClubHeadProfile.user),
    )

    # Public & non-admin users only see Approved clubs
    approval_filter = (request.args.get("approval_status") or "").strip()
    if user and user.role == "admin":
        if approval_filter:
            query = query.filter(Club.approval_status == approval_filter)
    else:
        query = query.filter(Club.approval_status == "Approved")

    category = (request.args.get("category") or "").strip()
    status = (request.args.get("status") or "").strip()
    experience_level = (request.args.get("experience_level") or "").strip()
    beginner_friendly = request.args.get("beginner_friendly")
    available_positions = request.args.get("available_positions")
    department = (request.args.get("department") or "").strip().lower()
    academic_year = (request.args.get("academic_year") or "").strip().lower()
    skill_filter = (request.args.get("skill") or "").strip().lower()
    search = (request.args.get("search") or "").strip().lower()
    sort_by = (request.args.get("sort") or "name").strip().lower()

    if category:
        query = query.filter(Club.category.ilike(category))
    if status in {"Open", "Closed", "Filled"}:
        query = query.filter(Club.status == status)
    if experience_level:
        query = query.filter(Club.experience_level.ilike(experience_level))
    if beginner_friendly in {"true", "1", "yes"}:
        query = query.filter(Club.is_beginner_friendly.is_(True))

    all_matching = query.order_by(Club.name.asc()).all()

    filtered = []
    for club in all_matching:
        req_names = [r.skill.name.lower() for r in club.requirements if r.skill]
        if search:
            haystack = " ".join(
                [
                    club.name or "",
                    club.category or "",
                    club.description or "",
                    " ".join(str(a) for a in (club.activities or [])),
                    " ".join(str(i) for i in (club.interests or [])),
                    " ".join(req_names),
                ]
            ).lower()
            if search not in haystack:
                continue
        if department:
            depts = [str(d).lower() for d in (club.department_eligibility or [])]
            if depts and "all" not in depts and not any(department in d for d in depts):
                continue
        if academic_year:
            years = [str(y).lower() for y in (club.academic_eligibility or [])]
            if years and "all" not in years and not any(academic_year in y for y in years):
                continue
        if skill_filter:
            if not any(skill_filter in n for n in req_names):
                continue
        if available_positions in {"true", "1", "yes"}:
            if not any(p.status == "Open" for p in club.positions):
                continue
        filtered.append(club)

    app_counts = dict(
        db.session.query(Application.club_id, func.count(Application.id))
        .group_by(Application.club_id)
        .all()
    )

    relevance_map: dict[int, int] = {}
    if sort_by == "relevant" and user and user.role == "student" and user.student_profile:
        for club in filtered:
            relevance_map[club.id] = recommender_engine.score_club(user.student_profile, club)["match_percentage"]
        filtered.sort(key=lambda c: (-relevance_map.get(c.id, 0), c.name.lower()))
    elif sort_by == "popular":
        filtered.sort(
            key=lambda c: (
                -app_counts.get(c.id, 0),
                -sum(1 for p in c.positions if p.status == "Open"),
                c.name.lower(),
            )
        )
    elif sort_by == "recent":
        filtered.sort(
            key=lambda c: (c.created_at.isoformat() if c.created_at else "", c.id),
            reverse=True,
        )
    elif sort_by == "beginner_friendly":
        filtered.sort(
            key=lambda c: (
                0 if c.is_beginner_friendly else 1,
                -sum(1 for p in c.positions if p.status == "Open"),
                c.name.lower(),
            )
        )
    else:
        filtered.sort(key=lambda c: c.name.lower())

    try:
        page = max(1, int(request.args.get("page", 1)))
    except ValueError:
        page = 1
    try:
        per_page = min(100, max(1, int(request.args.get("per_page", 24))))
    except ValueError:
        per_page = 24
    total = len(filtered)
    start = (page - 1) * per_page
    paged = filtered[start : start + per_page]

    clubs_payload = []
    for c in paged:
        item = c.to_dict(include_details=True)
        item["applications_count"] = int(app_counts.get(c.id, 0))
        if c.id in relevance_map:
            item["match_percentage"] = relevance_map[c.id]
        clubs_payload.append(item)

    return jsonify(
        {
            "clubs": clubs_payload,
            "pagination": {
                "page": page,
                "per_page": per_page,
                "total": total,
                "pages": max(1, (total + per_page - 1) // per_page),
                "has_next": start + per_page < total,
                "has_prev": page > 1,
            },
        }
    ), 200


@clubs_bp.get("/my")
@roles_required("club_head")
def my_managed_clubs():
    user = get_current_user()
    if not user.club_head_profile:
        return jsonify({"clubs": [], "stats": {}}), 200
    clubs = Club.query.filter_by(club_head_id=user.club_head_profile.id).all()
    club_ids = [c.id for c in clubs]
    apps = Application.query.filter(Application.club_id.in_(club_ids)).all() if club_ids else []
    open_positions = (
        ClubPosition.query.filter(ClubPosition.club_id.in_(club_ids), ClubPosition.status == "Open").count()
        if club_ids
        else 0
    )
    filled_positions = (
        ClubPosition.query.filter(ClubPosition.club_id.in_(club_ids), ClubPosition.status == "Filled").count()
        if club_ids
        else 0
    )

    stats = {
        "total_clubs": len(clubs),
        "total_applicants": len(apps),
        "pending_applications": sum(1 for a in apps if a.status in {"Pending", "Under Review"}),
        "shortlisted_applications": sum(1 for a in apps if a.status == "Shortlisted"),
        "selected_applications": sum(1 for a in apps if a.status == "Selected"),
        "open_positions": open_positions,
        "filled_positions": filled_positions,
    }
    return jsonify(
        {
            "clubs": [c.to_dict(include_details=True) for c in clubs],
            "stats": stats,
        }
    ), 200


@clubs_bp.get("/<int:club_id>")
def get_club(club_id: int):
    club = Club.query.get_or_404(club_id)
    user = _optional_current_user()
    if club.approval_status != "Approved":
        if not user or (user.role != "admin" and not user_owns_club(user, club)):
            return jsonify({"error": "Club not found"}), 404
    return jsonify({"club": club.to_dict(include_details=True)}), 200


@clubs_bp.post("")
@roles_required("admin", "club_head")
def create_club():
    user = get_current_user()
    payload = request.get_json(silent=True) or {}
    name = (payload.get("name") or "").strip()
    category = (payload.get("category") or "").strip()
    description = (payload.get("description") or "").strip()

    if len(name) < 2 or not category or len(description) < 10:
        return jsonify({"error": "name, category, and description (min 10 chars) are required"}), 400

    slug = slugify(name)
    if Club.query.filter((Club.name.ilike(name)) | (Club.slug == slug)).first():
        return jsonify({"error": "A club with this name already exists"}), 409

    is_admin = user.role == "admin"
    club_head_id = payload.get("club_head_id") if is_admin else (
        user.club_head_profile.id if user.club_head_profile else None
    )

    club = Club(
        name=name,
        slug=slug,
        logo_url=(payload.get("logo_url") or "").strip() or None,
        category=category,
        description=description,
        activities=payload.get("activities") or [],
        interests=payload.get("interests") or [category],
        club_head_id=club_head_id,
        department_eligibility=payload.get("department_eligibility") or ["All"],
        academic_eligibility=payload.get("academic_eligibility") or ["All"],
        meeting_schedule=(payload.get("meeting_schedule") or "").strip() or None,
        expected_hours_per_week=max(1, int(payload.get("expected_hours_per_week") or 4)),
        application_deadline=parse_iso_date(payload.get("application_deadline")),
        status=payload.get("status") if payload.get("status") in {"Open", "Closed", "Filled"} else "Open",
        approval_status="Approved" if is_admin else "Pending",
        is_beginner_friendly=bool(payload.get("is_beginner_friendly", True)),
        experience_level=payload.get("experience_level") or "All",
    )
    db.session.add(club)
    db.session.flush()

    raw_leader_email = payload.get("leader_email") or payload.get("club_head_email")
    if raw_leader_email:
        email_err = assign_manual_leader_email(
            club,
            raw_leader_email,
            leader_name=payload.get("leader_name"),
            allow_promote_existing_user=is_admin,
        )
        if email_err:
            db.session.rollback()
            return jsonify({"error": email_err}), 400

    if isinstance(payload.get("requirements"), list):
        _sync_club_requirements(club, payload["requirements"])

    if not is_admin:
        notify_admins(
            title="New Club Submission",
            message=f"{user.full_name} submitted '{club.name}' for approval.",
            notif_type="club_submission",
            related_entity_type="club",
            related_entity_id=club.id,
        )

    log_audit(
        actor_id=user.id,
        action="club_created",
        target_type="club",
        target_id=club.id,
        details={"name": club.name, "approval_status": club.approval_status, "leader_email": club.leader_email},
        ip_address=get_client_ip(),
    )
    db.session.commit()

    email_sent, email_status = (False, "No leader email set")
    if club.leader_email:
        email_sent, email_status = send_email(
            club.leader_email,
            f"You are listed as Club Leader for {club.name} — Club Connect",
            (
                f"Hello {club.leader_name or 'Club Leader'},\n\n"
                f"You have been assigned as the club leader email for '{club.name}' on Club Connect.\n"
                f"You will receive email notifications whenever students apply or withdraw applications.\n"
            ),
        )

    return jsonify(
        {
            "message": "Club created",
            "club": club.to_dict(include_details=True),
            "email_sent": email_sent,
            "email_status": email_status,
        }
    ), 201


@clubs_bp.put("/<int:club_id>")
@roles_required("admin", "club_head")
def update_club(club_id: int):
    user = get_current_user()
    club = Club.query.get_or_404(club_id)
    if not user_owns_club(user, club):
        return jsonify({"error": "You can only modify your assigned club"}), 403

    payload = request.get_json(silent=True) or {}
    for field in ("name", "category", "description", "logo_url", "meeting_schedule", "experience_level"):
        if field in payload and payload[field] is not None:
            setattr(club, field, str(payload[field]).strip())

    for json_field in ("activities", "interests", "department_eligibility", "academic_eligibility"):
        if json_field in payload and isinstance(payload[json_field], list):
            setattr(club, json_field, payload[json_field])

    if "expected_hours_per_week" in payload:
        club.expected_hours_per_week = max(1, int(payload["expected_hours_per_week"] or 4))
    if "is_beginner_friendly" in payload:
        club.is_beginner_friendly = bool(payload["is_beginner_friendly"])
    if "application_deadline" in payload:
        club.application_deadline = parse_iso_date(payload["application_deadline"])
    if "status" in payload and payload["status"] in {"Open", "Closed", "Filled"}:
        club.status = payload["status"]
    if user.role == "admin" and "club_head_id" in payload:
        club.club_head_id = payload["club_head_id"]
    if "leader_email" in payload or "club_head_email" in payload or "leader_name" in payload:
        raw_email = (
            payload.get("leader_email")
            if "leader_email" in payload
            else payload.get("club_head_email")
        )
        email_err = assign_manual_leader_email(
            club,
            raw_email,
            leader_name=payload.get("leader_name"),
            allow_promote_existing_user=(user.role == "admin"),
        )
        if email_err:
            db.session.rollback()
            return jsonify({"error": email_err}), 400

    if "requirements" in payload and isinstance(payload["requirements"], list):
        _sync_club_requirements(club, payload["requirements"])

    log_audit(
        actor_id=user.id,
        action="club_updated",
        target_type="club",
        target_id=club.id,
        ip_address=get_client_ip(),
    )
    db.session.commit()
    return jsonify({"message": "Club updated", "club": club.to_dict(include_details=True)}), 200


@clubs_bp.get("/<int:club_id>/skill-gap")
@roles_required("student")
def get_club_skill_gap(club_id: int):
    user = get_current_user()
    club = Club.query.get_or_404(club_id)
    gap = analyze_skill_gap(user.student_profile, club)
    return jsonify({"skill_gap": gap}), 200
