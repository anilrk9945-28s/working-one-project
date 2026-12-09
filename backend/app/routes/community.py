from collections import defaultdict
from datetime import datetime, timedelta, timezone
from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request
from sqlalchemy.orm import selectinload
from app.extensions import db
from app.middleware.auth import get_current_user, roles_required
from app.models import (
    Application,
    LoginHistory,
    StudentConnection,
    StudentProfile,
    StudentSkill,
    User,
)
from app.services.achievement_service import sync_student_achievements
from app.services.notification_service import create_notification

community_bp = Blueprint("community", __name__)


def _optional_current_user() -> User | None:
    try:
        verify_jwt_in_request(optional=True)
        ident = get_jwt_identity()
        return db.session.get(User, int(ident)) if ident else None
    except Exception:
        return None


def _serialize_peer_card(u: User, profile: StudentProfile | None, conn_status: str | None = None, conn_id: int | None = None) -> dict:
    privacy = profile.default_privacy() if profile else {}
    show_skills = privacy.get("show_skills", True)
    show_projects = privacy.get("show_projects", True)
    show_email = privacy.get("show_email", False)

    skills = []
    if profile and show_skills:
        skills = [
            {
                "skill_name": s.skill.name,
                "category": s.skill.category,
                "proficiency": s.proficiency,
            }
            for s in (profile.skills or [])
            if s.skill is not None
        ]

    projects = list(profile.projects or []) if (profile and show_projects) else []

    return {
        "user_id": u.id,
        "student_profile_id": profile.id if profile else None,
        "full_name": u.full_name,
        "email": u.email if show_email else None,
        "college": profile.college if profile else None,
        "department": profile.department if profile else None,
        "academic_year": profile.academic_year if profile else None,
        "bio": profile.bio if profile else None,
        "experience_level": profile.experience_level if profile else "Beginner",
        "career_goals": profile.career_goals if profile else None,
        "github_url": profile.github_url if (profile and show_projects) else None,
        "portfolio_url": profile.portfolio_url if (profile and show_projects) else None,
        "skills": skills,
        "non_technical_skills": list(profile.non_technical_skills or []) if (profile and show_skills) else [],
        "interests": list(profile.interests or []) if profile else [],
        "projects": projects,
        "open_to_teams": privacy.get("open_to_teams", True),
        "connection_status": conn_status,
        "connection_id": conn_id,
    }


@community_bp.get("/activity")
def community_activity():
    """Return new-user login metrics and existing/old users' login history, applied clubs, and skills/interests."""
    current_user = _optional_current_user()
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    cutoff_24h = now - timedelta(hours=24)
    cutoff_7d = now - timedelta(days=7)

    students = (
        User.query.options(
            selectinload(User.student_profile).selectinload(StudentProfile.skills).selectinload(StudentSkill.skill),
            selectinload(User.student_profile).selectinload(StudentProfile.applications).selectinload(Application.club),
            selectinload(User.student_profile).selectinload(StudentProfile.applications).selectinload(Application.position),
        )
        .filter_by(role="student", is_active=True)
        .order_by(User.created_at.asc())
        .all()
    )

    new_users_today = sum(1 for u in students if u.created_at and u.created_at >= cutoff_24h)
    new_users_this_week = sum(1 for u in students if u.created_at and u.created_at >= cutoff_7d)
    new_users_logged_in_today = sum(
        1
        for u in students
        if u.created_at
        and u.created_at >= cutoff_7d
        and u.last_login_at
        and u.last_login_at >= cutoff_24h
    )
    new_users_logged_in_total = sum(
        1
        for u in students
        if u.created_at and u.created_at >= cutoff_7d and (u.login_count or 0) > 0
    )
    active_logged_in_today = sum(
        1 for u in students if u.last_login_at and u.last_login_at >= cutoff_24h
    )

    # Batch-fetch login histories instead of N+1 queries inside the loop
    student_ids = [u.id for u in students]
    logins_by_user: dict[int, list[str]] = defaultdict(list)
    total_login_sessions = 0
    if student_ids:
        all_logins = (
            LoginHistory.query.filter(LoginHistory.user_id.in_(student_ids))
            .order_by(LoginHistory.logged_in_at.desc())
            .all()
        )
        total_login_sessions = len(all_logins)
        for lh in all_logins:
            if lh.logged_in_at and len(logins_by_user[lh.user_id]) < 8:
                logins_by_user[lh.user_id].append(lh.logged_in_at.isoformat())
    else:
        total_login_sessions = LoginHistory.query.count()

    search = (request.args.get("search") or "").strip().lower()
    club_filter = (request.args.get("club") or "").strip().lower()
    skill_filter = (request.args.get("skill") or "").strip().lower()
    member_scope = (request.args.get("scope") or "all").strip().lower()
    sort_by = (request.args.get("sort") or "oldest").strip().lower()

    rows = []
    for u in students:
        profile = u.student_profile
        is_new = bool(u.created_at and u.created_at >= cutoff_24h)

        if member_scope == "old" and (is_new or (current_user and u.id == current_user.id)):
            continue
        if member_scope == "new" and not is_new:
            continue

        skills = [
            {
                "skill_name": s.skill.name,
                "category": s.skill.category,
                "proficiency": s.proficiency,
            }
            for s in (profile.skills if profile else [])
            if s.skill is not None
        ]
        interests = list(profile.interests or []) if profile else []
        preferred_categories = list(profile.preferred_categories or []) if profile else []

        clubs_applied = [
            {
                "application_id": a.id,
                "club_id": a.club_id,
                "club_name": a.club.name if a.club else None,
                "club_category": a.club.category if a.club else None,
                "position_title": a.position.title if a.position else None,
                "status": a.status,
                "applied_at": a.applied_at.isoformat() if a.applied_at else None,
            }
            for a in (profile.applications if profile else [])
            if a.status != "Withdrawn"
        ]

        if search:
            haystack = " ".join(
                [
                    u.full_name or "",
                    (profile.department if profile else "") or "",
                    (profile.college if profile else "") or "",
                    " ".join(interests),
                    " ".join(s["skill_name"] for s in skills),
                    " ".join(c["club_name"] or "" for c in clubs_applied),
                ]
            ).lower()
            if search not in haystack:
                continue

        if club_filter:
            if not any(
                club_filter in (c["club_name"] or "").lower()
                or club_filter in (c["club_category"] or "").lower()
                for c in clubs_applied
            ):
                continue

        if skill_filter:
            skill_hay = " ".join(
                [s["skill_name"] for s in skills] + interests + preferred_categories
            ).lower()
            if skill_filter not in skill_hay:
                continue

        recent_logins = logins_by_user.get(u.id, [])

        rows.append(
            {
                "id": u.id,
                "full_name": u.full_name,
                "is_current_user": bool(current_user and u.id == current_user.id),
                "member_type": "New User" if is_new else "Existing Member",
                "college": profile.college if profile else None,
                "department": profile.department if profile else None,
                "academic_year": profile.academic_year if profile else None,
                "joined_at": u.created_at.isoformat() if u.created_at else None,
                "last_login_at": u.last_login_at.isoformat() if u.last_login_at else None,
                "login_count": u.login_count or len(recent_logins),
                "recent_logins": recent_logins,
                "clubs_applied": clubs_applied,
                "skills": skills,
                "interests": interests,
                "preferred_categories": preferred_categories,
            }
        )

    if sort_by == "recent_login":
        rows.sort(
            key=lambda r: r["last_login_at"] or r["joined_at"] or "",
            reverse=True,
        )
    else:
        rows.sort(key=lambda r: r["joined_at"] or "")

    return jsonify(
        {
            "stats": {
                "total_registered_students": len(students),
                "new_users_today": new_users_today,
                "new_users_this_week": new_users_this_week,
                "new_users_logged_in_today": new_users_logged_in_today,
                "new_users_logged_in_total": new_users_logged_in_total,
                "active_logged_in_today": active_logged_in_today,
                "total_login_sessions": total_login_sessions,
            },
            "users_activity": rows,
        }
    ), 200


@community_bp.get("/peers")
def discover_peers():
    """Discover students, filter by skill/department, view portfolios respecting privacy."""
    current_user = _optional_current_user()
    my_profile_id = (
        current_user.student_profile.id
        if current_user and current_user.role == "student" and current_user.student_profile
        else None
    )

    search = (request.args.get("search") or "").strip().lower()
    skill = (request.args.get("skill") or "").strip().lower()
    department = (request.args.get("department") or "").strip().lower()
    open_teams_only = request.args.get("open_to_teams", "false").lower() in {"true", "1"}

    conn_map: dict[int, tuple[str, int]] = {}
    if my_profile_id:
        conns = StudentConnection.query.filter(
            (StudentConnection.requester_profile_id == my_profile_id)
            | (StudentConnection.target_profile_id == my_profile_id)
        ).all()
        for c in conns:
            other_id = c.target_profile_id if c.requester_profile_id == my_profile_id else c.requester_profile_id
            label = c.status
            if c.status == "Pending":
                label = "Sent" if c.requester_profile_id == my_profile_id else "Incoming"
            conn_map[other_id] = (label, c.id)

    students = (
        User.query.options(
            selectinload(User.student_profile).selectinload(StudentProfile.skills).selectinload(StudentSkill.skill),
        )
        .filter_by(role="student", is_active=True)
        .order_by(User.created_at.desc())
        .all()
    )

    peers = []
    for u in students:
        if current_user and u.id == current_user.id:
            continue
        profile = u.student_profile
        if not profile:
            continue
        privacy = profile.default_privacy()
        if open_teams_only and not privacy.get("open_to_teams", True):
            continue
        if department and department not in (profile.department or "").lower():
            continue

        skill_names = [s.skill.name.lower() for s in (profile.skills or []) if s.skill is not None]
        non_tech = [str(s).lower() for s in (profile.non_technical_skills or [])]
        interests = [str(i).lower() for i in (profile.interests or [])]
        if skill and not any(skill in sn for sn in skill_names + non_tech):
            continue
        if search:
            hay = " ".join(
                [u.full_name or "", profile.department or "", profile.college or "", profile.bio or ""]
                + skill_names
                + non_tech
                + interests
            ).lower()
            if search not in hay:
                continue

        status_pair = conn_map.get(profile.id)
        peers.append(
            _serialize_peer_card(
                u,
                profile,
                conn_status=status_pair[0] if status_pair else None,
                conn_id=status_pair[1] if status_pair else None,
            )
        )

    return jsonify({"peers": peers}), 200


_COMPLEMENTARY_GROUPS = {
    "ai_ml": {"python", "machine learning", "deep learning", "data analysis", "ai/ml", "data science"},
    "web_frontend": {"react", "javascript", "typescript", "html", "css", "frontend", "web development"},
    "backend_db": {"sql", "python", "node", "flask", "django", "database", "databases", "postgresql"},
    "design_ux": {"ui/ux design", "figma", "design & crafts", "stage design", "photography", "video editing"},
    "hardware_robotics": {"robotics", "arduino & embedded", "ros", "3d cad & modeling"},
    "business_comm": {"product strategy", "public speaking", "event management", "creative writing"},
}


def _skill_group(skill_name: str) -> str | None:
    low = skill_name.strip().lower()
    for group, members in _COMPLEMENTARY_GROUPS.items():
        if low in members or any(m in low for m in members):
            return group
    return None


@community_bp.get("/team-finder")
@roles_required("student")
def team_finder():
    """Find project teammates with complementary skills."""
    user = get_current_user()
    my_profile = (
        StudentProfile.query.options(
            selectinload(StudentProfile.skills).selectinload(StudentSkill.skill)
        )
        .filter_by(user_id=user.id)
        .first()
        or user.student_profile
    )

    desired_skill = (request.args.get("desired_skill") or "").strip().lower()
    department = (request.args.get("department") or "").strip().lower()

    my_skills = {s.skill.name.lower() for s in (my_profile.skills or []) if s.skill is not None}
    my_groups = {g for sk in my_skills if (g := _skill_group(sk)) is not None}

    conns = StudentConnection.query.filter(
        (StudentConnection.requester_profile_id == my_profile.id)
        | (StudentConnection.target_profile_id == my_profile.id)
    ).all()
    conn_map: dict[int, tuple[str, int]] = {}
    for c in conns:
        other_id = c.target_profile_id if c.requester_profile_id == my_profile.id else c.requester_profile_id
        label = c.status if c.status != "Pending" else ("Sent" if c.requester_profile_id == my_profile.id else "Incoming")
        conn_map[other_id] = (label, c.id)

    others = (
        User.query.options(
            selectinload(User.student_profile).selectinload(StudentProfile.skills).selectinload(StudentSkill.skill)
        )
        .filter(User.role == "student", User.is_active.is_(True), User.id != user.id)
        .all()
    )

    teammates = []
    for u in others:
        profile = u.student_profile
        if not profile:
            continue
        privacy = profile.default_privacy()
        if not privacy.get("open_to_teams", True) or not privacy.get("show_skills", True):
            continue
        if department and department not in (profile.department or "").lower():
            continue

        their_skills_raw = [s.skill.name for s in (profile.skills or []) if s.skill is not None]
        their_skills = {s.lower() for s in their_skills_raw}
        if desired_skill and not any(desired_skill in s for s in their_skills):
            continue

        complementary = [s for s in their_skills_raw if s.lower() not in my_skills]
        their_groups = {g for sk in their_skills if (g := _skill_group(sk)) is not None}
        new_groups = their_groups - my_groups
        shared_interests = sorted(
            {i.lower() for i in (my_profile.interests or [])}.intersection(
                {i.lower() for i in (profile.interests or [])}
            )
        )

        score = min(
            100,
            len(new_groups) * 30
            + len(complementary) * 12
            + len(shared_interests) * 10
            + (15 if desired_skill and any(desired_skill in s for s in their_skills) else 0),
        )
        if not complementary and not shared_interests:
            continue

        status_pair = conn_map.get(profile.id)
        card = _serialize_peer_card(
            u,
            profile,
            conn_status=status_pair[0] if status_pair else None,
            conn_id=status_pair[1] if status_pair else None,
        )
        card["complementary_skills"] = complementary[:6]
        card["shared_interests"] = [i.title() for i in shared_interests[:4]]
        card["team_synergy_score"] = score
        card["synergy_reason"] = (
            f"Brings complementary {', '.join(complementary[:3])}"
            if complementary
            else f"Shares interests in {', '.join(card['shared_interests'][:2])}"
        )
        teammates.append(card)

    teammates.sort(key=lambda t: (-t["team_synergy_score"], t["full_name"]))
    return jsonify({"teammates": teammates}), 200


@community_bp.get("/connections")
@roles_required("student")
def list_connections():
    user = get_current_user()
    my_id = user.student_profile.id
    conns = (
        StudentConnection.query.options(
            selectinload(StudentConnection.requester).selectinload(StudentProfile.user),
            selectinload(StudentConnection.target).selectinload(StudentProfile.user),
        )
        .filter(
            (StudentConnection.requester_profile_id == my_id)
            | (StudentConnection.target_profile_id == my_id)
        )
        .order_by(StudentConnection.updated_at.desc())
        .all()
    )
    return jsonify({"connections": [c.to_dict() for c in conns]}), 200


@community_bp.post("/connect")
@roles_required("student")
def send_connection_request():
    user = get_current_user()
    my_profile = user.student_profile
    payload = request.get_json(silent=True) or {}
    target_profile_id = payload.get("target_profile_id")
    message = (payload.get("message") or "").strip()[:300] or None

    if not target_profile_id:
        return jsonify({"error": "target_profile_id is required"}), 400
    if int(target_profile_id) == my_profile.id:
        return jsonify({"error": "Cannot connect with yourself"}), 400

    target = db.session.get(StudentProfile, int(target_profile_id))
    if not target:
        return jsonify({"error": "Student not found"}), 404

    existing = StudentConnection.query.filter(
        (
            (StudentConnection.requester_profile_id == my_profile.id)
            & (StudentConnection.target_profile_id == target.id)
        )
        | (
            (StudentConnection.requester_profile_id == target.id)
            & (StudentConnection.target_profile_id == my_profile.id)
        )
    ).first()

    if existing:
        return jsonify(
            {"message": f"Connection already exists ({existing.status})", "connection": existing.to_dict()}
        ), 200

    conn = StudentConnection(
        requester_profile_id=my_profile.id,
        target_profile_id=target.id,
        status="Pending",
        message=message,
    )
    db.session.add(conn)
    create_notification(
        user_id=target.user_id,
        title="New Teammate Connection Request",
        message=f"{user.full_name} wants to connect for project/club collaboration.",
        notif_type="connection_request",
        related_entity_type="student_profile",
        related_entity_id=my_profile.id,
    )
    db.session.commit()
    return jsonify({"message": "Connection request sent", "connection": conn.to_dict()}), 201


@community_bp.patch("/connections/<int:conn_id>")
@roles_required("student")
def respond_connection(conn_id: int):
    user = get_current_user()
    my_profile = user.student_profile
    conn = db.session.get(StudentConnection, conn_id)
    if not conn:
        return jsonify({"error": "Connection not found"}), 404
    if conn.target_profile_id != my_profile.id:
        return jsonify({"error": "Only the recipient can respond to this request"}), 403

    payload = request.get_json(silent=True) or {}
    decision = (payload.get("status") or "").strip()
    if decision not in {"Accepted", "Declined"}:
        return jsonify({"error": "status must be 'Accepted' or 'Declined'"}), 400

    conn.status = decision
    if decision == "Accepted":
        if conn.requester:
            sync_student_achievements(conn.requester, commit=False)
            create_notification(
                user_id=conn.requester.user_id,
                title="Connection Accepted",
                message=f"{user.full_name} accepted your teammate connection request!",
                notif_type="connection_accepted",
                related_entity_type="student_profile",
                related_entity_id=my_profile.id,
            )
        sync_student_achievements(my_profile, commit=False)
    db.session.commit()
    return jsonify({"message": f"Connection {decision.lower()}", "connection": conn.to_dict()}), 200
