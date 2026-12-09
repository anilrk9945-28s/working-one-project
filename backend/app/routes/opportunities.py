from datetime import date, datetime, timedelta, timezone
from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request
from sqlalchemy.orm import selectinload
from app.extensions import db
from app.middleware.auth import get_client_ip, get_current_user, roles_required
from app.models import (
    OPPORTUNITY_APPLICATION_STATUSES,
    Opportunity,
    OpportunityApplication,
    SavedOpportunity,
    StudentProfile,
    StudentSkill,
    User,
)
from app.services.achievement_service import sync_student_achievements
from app.services.audit_service import log_audit
from app.services.email_service import (
    get_delivery_mode,
    is_mail_test_mode,
    is_smtp_configured,
    resolve_coordinator_email,
    send_and_log_opportunity_email,
    send_email,
)
from app.services.notification_service import create_notification
from app.services.recommendation_service import (
    email_matching_opportunities_to_student,
    get_matching_opportunities_for_student,
    score_opportunity_for_student,
)
from app.utils.validators import normalize_email, paginate_query, parse_iso_date, validate_url

opportunities_bp = Blueprint("opportunities", __name__)


def _optional_user() -> User | None:
    try:
        verify_jwt_in_request(optional=True)
        ident = get_jwt_identity()
        return db.session.get(User, int(ident)) if ident else None
    except Exception:
        return None


def _build_coordinator_email_body(user: User, student: StudentProfile, opp: Opportunity, app_date: str, notes: str | None) -> str:
    skills_list = [s.skill.name for s in (student.skills or []) if s.skill is not None]
    skills_text = ", ".join(skills_list) if skills_list else "Not specified yet"
    req_text = ", ".join(opp.required_skills or []) or "Open to all"
    return (
        f"Hello Coordinator,\n\n"
        f"A student has applied for an opportunity on Club Connect:\n\n"
        f"--- OPPORTUNITY DETAILS ---\n"
        f"Title: {opp.title}\n"
        f"Category: {opp.category}\n"
        f"Organizer: {opp.organizer}\n"
        f"Mode: {opp.mode} ({opp.location or 'Online / External'})\n"
        f"Event Dates: {opp.start_date} to {opp.end_date}\n"
        f"Registration Deadline: {opp.registration_deadline}\n"
        f"Required Skills: {req_text}\n\n"
        f"--- STUDENT APPLICANT ---\n"
        f"Student Name: {user.full_name}\n"
        f"Student Email: {user.email}\n"
        f"Department: {student.department or 'Not specified'}\n"
        f"Academic Year: {student.academic_year or 'Not specified'}\n"
        f"Student Skills: {skills_text}\n"
        f"Application Date: {app_date}\n"
        + (f"Applicant Notes: {notes}\n" if notes else "")
        + "\nPlease review this application in the Club Connect coordinator/admin portal.\n"
    )


def _build_student_confirmation_body(user: User, opp: Opportunity, app_date: str) -> str:
    return (
        f"Hello {user.full_name},\n\n"
        f"Your application for '{opp.title}' has been recorded on Club Connect.\n\n"
        f"Category: {opp.category}\n"
        f"Organizer: {opp.organizer}\n"
        f"Mode: {opp.mode} ({opp.location or 'External / Online'})\n"
        f"Dates: {opp.start_date} to {opp.end_date}\n"
        f"Registration Deadline: {opp.registration_deadline}\n"
        f"Application Date: {app_date}\n"
        f"Current Status: Applied\n"
        f"Eligibility: {opp.eligibility}\n"
        f"Required Skills: {', '.join(opp.required_skills or []) or 'General'}\n"
        + (f"Registration Link: {opp.registration_link}\n" if opp.registration_link else "")
        + f"\nDescription:\n{opp.description}\n"
    )


@opportunities_bp.get("")
def list_opportunities():
    user = _optional_user()
    search = (request.args.get("search") or "").strip()
    category = (request.args.get("category") or "").strip()
    mode = (request.args.get("mode") or "").strip()
    deadline_filter = (request.args.get("deadline") or "").strip().lower()
    include_expired = request.args.get("include_expired", "false").lower() in {"true", "1"}

    today = date.today()
    query = Opportunity.query
    if not (user and user.role == "admin"):
        query = query.filter(Opportunity.is_approved.is_(True))
    if not include_expired and not (user and user.role == "admin"):
        query = query.filter(Opportunity.registration_deadline >= today)
    if category:
        query = query.filter(Opportunity.category.ilike(category))
    if mode:
        query = query.filter(Opportunity.mode.ilike(mode))
    if deadline_filter == "this_week":
        query = query.filter(
            Opportunity.registration_deadline >= today,
            Opportunity.registration_deadline <= today + timedelta(days=7),
        )
    elif deadline_filter == "this_month":
        query = query.filter(
            Opportunity.registration_deadline >= today,
            Opportunity.registration_deadline <= today + timedelta(days=30),
        )
    if search:
        query = query.filter(
            (Opportunity.title.ilike(f"%{search}%"))
            | (Opportunity.organizer.ilike(f"%{search}%"))
            | (Opportunity.category.ilike(f"%{search}%"))
            | (Opportunity.description.ilike(f"%{search}%"))
        )

    saved_ids: set[int] = set()
    applied_map: dict[int, str] = {}
    recommended_opportunities = []
    if user and user.role == "student" and user.student_profile:
        student = (
            StudentProfile.query.options(
                selectinload(StudentProfile.skills).selectinload(StudentSkill.skill)
            )
            .filter_by(id=user.student_profile.id)
            .first()
            or user.student_profile
        )
        saved_ids = {
            s.opportunity_id
            for s in SavedOpportunity.query.filter_by(student_profile_id=student.id).all()
        }
        applied_map = {
            a.opportunity_id: a.status
            for a in OpportunityApplication.query.filter_by(student_profile_id=student.id).all()
        }
        all_approved = Opportunity.query.filter(
            Opportunity.is_approved.is_(True),
            Opportunity.registration_deadline >= today,
        ).all()
        recommended_opportunities = get_matching_opportunities_for_student(
            student,
            limit=6,
            saved_ids=saved_ids,
            applied_map=applied_map,
            opportunities=all_approved,
        )

    items, meta = paginate_query(query.order_by(Opportunity.registration_deadline.asc()))
    return jsonify(
        {
            "opportunities": [
                o.to_dict(
                    is_saved=(o.id in saved_ids),
                    application_status=applied_map.get(o.id),
                    has_applied=(o.id in applied_map),
                )
                for o in items
            ],
            "recommended_opportunities": recommended_opportunities,
            "pagination": meta,
        }
    ), 200


@opportunities_bp.get("/recommended")
@roles_required("student")
def recommended_opportunities():
    user = get_current_user()
    student = user.student_profile
    saved_ids = {
        s.opportunity_id
        for s in SavedOpportunity.query.filter_by(student_profile_id=student.id).all()
    }
    applied_map = {
        a.opportunity_id: a.status
        for a in OpportunityApplication.query.filter_by(student_profile_id=student.id).all()
    }
    matches = get_matching_opportunities_for_student(
        student, limit=12, saved_ids=saved_ids, applied_map=applied_map
    )
    return jsonify({"recommended_opportunities": matches}), 200


@opportunities_bp.post("/email-recommendations")
@roles_required("student")
def send_recommended_opportunities_email():
    user = get_current_user()
    sent, status, count = email_matching_opportunities_to_student(user.student_profile, limit=6)
    return jsonify(
        {
            "email_sent": sent,
            "email_status": status,
            "matched_count": count,
        }
    ), (200 if sent or count == 0 else 400)


def _process_opportunity_application(user: User, opp: Opportunity, notes: str | None = None):
    student = user.student_profile
    if opp.is_expired:
        return jsonify({"error": "This opportunity's registration deadline has passed."}), 400

    existing_app = OpportunityApplication.query.filter_by(
        student_profile_id=student.id, opportunity_id=opp.id
    ).first()
    if existing_app:
        return jsonify(
            {
                "error": "You have already applied for this opportunity.",
                "already_applied": True,
                "duplicate_prevented": True,
                "application": existing_app.to_dict(),
                "email_sent": existing_app.student_email_sent,
                "coordinator_email_sent": existing_app.coordinator_email_sent,
                "email_status": "Duplicate notification prevented — your application was already submitted.",
            }
        ), 409

    # Auto-bookmark when applying
    existing_save = SavedOpportunity.query.filter_by(
        student_profile_id=student.id, opportunity_id=opp.id
    ).first()
    if not existing_save:
        db.session.add(
            SavedOpportunity(student_profile_id=student.id, opportunity_id=opp.id)
        )

    coord_email, routing_group, routing_desc = resolve_coordinator_email(
        category=opp.category,
        title=opp.title,
        skills=opp.required_skills or [],
        opportunity=opp,
    )

    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    opp_app = OpportunityApplication(
        student_profile_id=student.id,
        opportunity_id=opp.id,
        status="Applied",
        notes=notes,
        coordinator_email=coord_email,
        routing_group=routing_group,
    )
    db.session.add(opp_app)

    create_notification(
        user_id=user.id,
        title=f"Opportunity Application Submitted: {opp.title}",
        message=f"You applied for '{opp.title}' ({opp.category}) by {opp.organizer}. Status: Applied.",
        notif_type="opportunity_registered",
        related_entity_type="opportunity",
        related_entity_id=opp.id,
    )
    log_audit(
        actor_id=user.id,
        action="opportunity_applied",
        target_type="opportunity",
        target_id=opp.id,
        details={
            "title": opp.title,
            "category": opp.category,
            "routing_group": routing_group,
            "coordinator_email": coord_email,
        },
        ip_address=get_client_ip(),
    )
    # Persist the application first so coordinator notifications only fire after successful submission
    db.session.commit()

    # Send coordinator notification (only if coordinator email is mapped) and log to outbox
    coord_sent = False
    coord_status = routing_desc
    if coord_email:
        coord_body = _build_coordinator_email_body(user, student, opp, now_str, notes)
        coord_sent, coord_status = send_and_log_opportunity_email(
            opp_app_id=opp_app.id,
            to_email=coord_email,
            recipient_role="coordinator",
            category=opp.category,
            routing_group=routing_group,
            subject=f"[{opp.category}] New Student Application: {user.full_name} — {opp.title}",
            body_text=coord_body,
            reply_to=user.email,
        )

    # Send student confirmation email and log to outbox
    stu_sent, stu_status = send_and_log_opportunity_email(
        opp_app_id=opp_app.id,
        to_email=user.email,
        recipient_role="student",
        category=opp.category,
        routing_group="student_confirmation",
        subject=f"Application Confirmed: {opp.title} — Club Connect",
        body_text=_build_student_confirmation_body(user, opp, now_str),
    )

    opp_app.coordinator_email_sent = coord_sent
    opp_app.coordinator_email_status = coord_status[:250] if coord_status else None
    opp_app.student_email_sent = stu_sent
    opp_app.student_email_status = stu_status[:250] if stu_status else None
    db.session.commit()

    return jsonify(
        {
            "message": f"Application submitted for {opp.title}!",
            "is_saved": True,
            "has_applied": True,
            "application_status": opp_app.status,
            "application": opp_app.to_dict(),
            "routing_group": routing_group,
            "coordinator_email": coord_email,
            "coordinator_email_sent": coord_sent,
            "coordinator_email_status": coord_status,
            "email_sent": stu_sent,
            "email_status": stu_status,
            "smtp_configured": is_smtp_configured(),
            "mail_test_mode": is_mail_test_mode(),
            "delivery_mode": get_delivery_mode(),
        }
    ), 201


@opportunities_bp.post("/<int:opp_id>/apply")
@roles_required("student")
def apply_for_opportunity(opp_id: int):
    user = get_current_user()
    opp = db.session.get(Opportunity, opp_id)
    if not opp:
        return jsonify({"error": "Opportunity not found"}), 404
    payload = request.get_json(silent=True) or {}
    notes = (payload.get("notes") or "").strip() or None
    return _process_opportunity_application(user, opp, notes=notes)


@opportunities_bp.post("/<int:opp_id>/interest")
@roles_required("student")
def register_opportunity_interest(opp_id: int):
    """Backward-compatible endpoint that records application & sends category-routed emails once."""
    user = get_current_user()
    opp = db.session.get(Opportunity, opp_id)
    if not opp:
        return jsonify({"error": "Opportunity not found"}), 404
    payload = request.get_json(silent=True) or {}
    notes = (payload.get("notes") or "").strip() or None
    resp, code = _process_opportunity_application(user, opp, notes=notes)
    # Preserve 200 on first-time interest call for legacy clients/tests
    if code == 201:
        return resp, 200
    return resp, code


@opportunities_bp.get("/applications/my")
@roles_required("student")
def my_opportunity_applications():
    user = get_current_user()
    apps = (
        OpportunityApplication.query.options(selectinload(OpportunityApplication.opportunity))
        .filter_by(student_profile_id=user.student_profile.id)
        .order_by(OpportunityApplication.applied_at.desc())
        .all()
    )
    return jsonify({"applications": [a.to_dict() for a in apps]}), 200


@opportunities_bp.get("/applications")
@roles_required("admin", "club_head")
def list_all_opportunity_applications():
    status = (request.args.get("status") or "").strip()
    query = OpportunityApplication.query.options(
        selectinload(OpportunityApplication.opportunity),
        selectinload(OpportunityApplication.student_profile).selectinload(StudentProfile.user),
    )
    if status in OPPORTUNITY_APPLICATION_STATUSES:
        query = query.filter(OpportunityApplication.status == status)
    apps = query.order_by(OpportunityApplication.applied_at.desc()).all()
    return jsonify({"applications": [a.to_dict(include_student=True) for a in apps]}), 200


@opportunities_bp.patch("/applications/<int:app_id>/status")
@roles_required("admin")
def update_opportunity_application_status(app_id: int):
    user = get_current_user()
    opp_app = db.session.get(OpportunityApplication, app_id)
    if not opp_app:
        return jsonify({"error": "Application not found"}), 404
    payload = request.get_json(silent=True) or {}
    new_status = (payload.get("status") or "").strip()
    if new_status not in OPPORTUNITY_APPLICATION_STATUSES:
        return jsonify({"error": f"status must be one of {OPPORTUNITY_APPLICATION_STATUSES}"}), 400

    opp_app.status = new_status
    if opp_app.student_profile:
        create_notification(
            user_id=opp_app.student_profile.user_id,
            title=f"Opportunity Status: {new_status}",
            message=f"Your application for '{opp_app.opportunity.title if opp_app.opportunity else 'Opportunity'}' is now {new_status}.",
            notif_type="opportunity_status",
            related_entity_type="opportunity",
            related_entity_id=opp_app.opportunity_id,
        )
        if new_status == "Accepted":
            sync_student_achievements(opp_app.student_profile, commit=False)
    db.session.commit()
    return jsonify({"message": f"Status updated to {new_status}", "application": opp_app.to_dict(include_student=True)}), 200


@opportunities_bp.post("")
@roles_required("admin")
def create_opportunity():
    user = get_current_user()
    payload = request.get_json(silent=True) or {}

    title = (payload.get("title") or "").strip()
    description = (payload.get("description") or "").strip()
    organizer = (payload.get("organizer") or "").strip()
    category = (payload.get("category") or "").strip()
    start_date = parse_iso_date(payload.get("start_date"))
    end_date = parse_iso_date(payload.get("end_date"))
    reg_deadline = parse_iso_date(payload.get("registration_deadline"))
    reg_link = (payload.get("registration_link") or "").strip() or None
    raw_coord = (payload.get("coordinator_email") or "").strip()
    coord_email = None
    if raw_coord:
        coord_email, coord_err = normalize_email(raw_coord)
        if coord_err:
            return jsonify({"error": f"Invalid coordinator_email: {coord_err}"}), 400

    if not title or not description or not organizer or not category:
        return jsonify({"error": "title, description, organizer, and category are required"}), 400
    if not start_date or not end_date or not reg_deadline:
        return jsonify(
            {"error": "start_date, end_date, and registration_deadline (YYYY-MM-DD) are required"}
        ), 400
    if not validate_url(reg_link):
        return jsonify({"error": "registration_link must start with http:// or https://"}), 400

    opp = Opportunity(
        title=title,
        description=description,
        organizer=organizer,
        category=category,
        coordinator_email=coord_email,
        registration_link=reg_link,
        start_date=start_date,
        end_date=end_date,
        registration_deadline=reg_deadline,
        eligibility=(payload.get("eligibility") or "All college students").strip(),
        required_skills=payload.get("required_skills") or [],
        mode=payload.get("mode") if payload.get("mode") in {"Online", "Offline", "Hybrid"} else "Online",
        location=(payload.get("location") or "").strip() or None,
        is_approved=bool(payload.get("is_approved", True)),
        created_by=user.id,
    )
    db.session.add(opp)
    db.session.flush()

    matched_students = []
    if opp.is_approved:
        students = StudentProfile.query.options(
            selectinload(StudentProfile.skills).selectinload(StudentSkill.skill),
            selectinload(StudentProfile.user),
        ).all()
        for stu in students:
            score, reasons = score_opportunity_for_student(stu, opp)
            if score >= 20:
                create_notification(
                    user_id=stu.user_id,
                    title="New Matching Opportunity",
                    message=f"{opp.title} ({opp.category}) matches your profile ({'; '.join(reasons)}).",
                    notif_type="matching_opportunity",
                    related_entity_type="opportunity",
                    related_entity_id=opp.id,
                )
                matched_students.append((stu, reasons))

    log_audit(
        actor_id=user.id,
        action="opportunity_created",
        target_type="opportunity",
        target_id=opp.id,
        ip_address=get_client_ip(),
    )
    db.session.commit()

    emails_sent = 0
    if is_smtp_configured() or current_app.config.get("TESTING"):
        for stu, reasons in matched_students:
            if stu.user and stu.user.email:
                sent, _ = send_email(
                    stu.user.email,
                    f"New Matching Opportunity: {opp.title} — Club Connect",
                    (
                        f"Hello {stu.user.full_name},\n\n"
                        f"A new out-of-college opportunity matches your skills/interests ({'; '.join(reasons)}):\n\n"
                        f"Title: {opp.title}\n"
                        f"Category: {opp.category}\n"
                        f"Organizer: {opp.organizer}\n"
                        f"Mode: {opp.mode} ({opp.location or 'External'})\n"
                        f"Registration Deadline: {opp.registration_deadline}\n\n"
                        f"{opp.description}\n"
                    ),
                )
                if sent:
                    emails_sent += 1

    return jsonify(
        {
            "message": "Opportunity created",
            "opportunity": opp.to_dict(),
            "notified_students": len(matched_students),
            "emails_sent": emails_sent,
        }
    ), 201


@opportunities_bp.put("/<int:opp_id>")
@roles_required("admin")
def update_opportunity(opp_id: int):
    user = get_current_user()
    opp = db.session.get(Opportunity, opp_id)
    if not opp:
        return jsonify({"error": "Opportunity not found"}), 404
    payload = request.get_json(silent=True) or {}

    for field in ("title", "description", "organizer", "category", "eligibility", "location", "mode"):
        if field in payload and payload[field] is not None:
            setattr(opp, field, str(payload[field]).strip())
    if "coordinator_email" in payload:
        raw_c = (payload["coordinator_email"] or "").strip()
        if not raw_c:
            opp.coordinator_email = None
        else:
            norm_c, err = normalize_email(raw_c)
            if err:
                return jsonify({"error": f"Invalid coordinator_email: {err}"}), 400
            opp.coordinator_email = norm_c
    if "registration_link" in payload:
        if not validate_url(payload["registration_link"]):
            return jsonify({"error": "Invalid registration_link URL"}), 400
        opp.registration_link = (payload["registration_link"] or "").strip() or None
    if "required_skills" in payload and isinstance(payload["required_skills"], list):
        opp.required_skills = payload["required_skills"]
    for date_field in ("start_date", "end_date", "registration_deadline"):
        if date_field in payload and payload[date_field]:
            parsed = parse_iso_date(payload[date_field])
            if parsed:
                setattr(opp, date_field, parsed)
    if "is_approved" in payload:
        opp.is_approved = bool(payload["is_approved"])

    log_audit(
        actor_id=user.id,
        action="opportunity_updated",
        target_type="opportunity",
        target_id=opp.id,
        ip_address=get_client_ip(),
    )
    db.session.commit()
    return jsonify({"message": "Opportunity updated", "opportunity": opp.to_dict()}), 200


@opportunities_bp.delete("/<int:opp_id>")
@roles_required("admin")
def delete_opportunity(opp_id: int):
    user = get_current_user()
    opp = db.session.get(Opportunity, opp_id)
    if not opp:
        return jsonify({"error": "Opportunity not found"}), 404
    log_audit(
        actor_id=user.id,
        action="opportunity_deleted",
        target_type="opportunity",
        target_id=opp.id,
        details={"title": opp.title},
        ip_address=get_client_ip(),
    )
    db.session.delete(opp)
    db.session.commit()
    return jsonify({"message": "Opportunity removed"}), 200


@opportunities_bp.post("/<int:opp_id>/save")
@roles_required("student")
def toggle_save_opportunity(opp_id: int):
    user = get_current_user()
    opp = db.session.get(Opportunity, opp_id)
    if not opp:
        return jsonify({"error": "Opportunity not found"}), 404
    existing = SavedOpportunity.query.filter_by(
        student_profile_id=user.student_profile.id, opportunity_id=opp.id
    ).first()
    if existing:
        db.session.delete(existing)
        db.session.commit()
        return jsonify({"message": "Opportunity removed from saved", "is_saved": False}), 200

    saved = SavedOpportunity(student_profile_id=user.student_profile.id, opportunity_id=opp.id)
    db.session.add(saved)
    db.session.commit()
    return jsonify({"message": "Opportunity bookmarked", "is_saved": True}), 201


@opportunities_bp.get("/saved")
@roles_required("student")
def list_saved_opportunities():
    user = get_current_user()
    saved = (
        SavedOpportunity.query.options(selectinload(SavedOpportunity.opportunity))
        .filter_by(student_profile_id=user.student_profile.id)
        .order_by(SavedOpportunity.created_at.desc())
        .all()
    )
    return jsonify({"saved_opportunities": [s.to_dict() for s in saved]}), 200
