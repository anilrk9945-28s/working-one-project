from datetime import date
from flask import Blueprint, jsonify, request
from app.extensions import db
from app.middleware.auth import get_client_ip, get_current_user, roles_required, user_owns_club
from app.models import (
    APPLICATION_STATUSES,
    Application,
    ApplicationReview,
    Club,
    ClubPosition,
)
from app.services.achievement_service import sync_student_achievements
from app.services.audit_service import log_audit
from app.services.club_leader_service import get_club_leader_email
from app.services.email_service import (
    resolve_coordinator_email,
    send_and_log_opportunity_email,
    send_email,
)
from app.services.notification_service import create_notification, notify_admins
from app.utils.validators import validate_url

applications_bp = Blueprint("applications", __name__)


@applications_bp.post("")
@roles_required("student")
def submit_application():
    user = get_current_user()
    student = user.student_profile
    payload = request.get_json(silent=True) or {}

    position_id = payload.get("position_id")
    intro = (payload.get("short_introduction") or "").strip()
    portfolio_link = (payload.get("portfolio_link") or "").strip() or None

    if not position_id or len(intro) < 10:
        return jsonify(
            {"error": "position_id and short_introduction (min 10 chars) are required"}
        ), 400
    if not validate_url(portfolio_link):
        return jsonify({"error": "portfolio_link must start with http:// or https://"}), 400

    position = ClubPosition.query.get_or_404(position_id)
    club = position.club

    if club.approval_status != "Approved" or club.status != "Open":
        return jsonify({"error": "This club is not currently accepting applications"}), 400
    if position.status != "Open":
        return jsonify({"error": f"Position is {position.status} and not accepting applications"}), 400
    if (position.filled_slots or 0) >= (position.total_slots or 0):
        return jsonify({"error": "All slots for this position are filled"}), 400

    today = date.today()
    effective_deadline = position.application_deadline or club.application_deadline
    if effective_deadline and effective_deadline < today:
        return jsonify({"error": "The application deadline for this position has passed"}), 400

    duplicate = Application.query.filter_by(
        student_profile_id=student.id, position_id=position.id
    ).first()
    if duplicate and duplicate.status != "Withdrawn":
        return jsonify({"error": "You have already applied for this position"}), 409

    try:
        if duplicate and duplicate.status == "Withdrawn":
            application = duplicate
            application.status = "Pending"
            application.short_introduction = intro
            application.relevant_skills = payload.get("relevant_skills") or [
                s.skill.name for s in student.skills if s.skill
            ]
            application.portfolio_link = portfolio_link or student.portfolio_url or student.github_url
            application.certificate_ids = payload.get("certificate_ids") or []
        else:
            application = Application(
                student_profile_id=student.id,
                club_id=club.id,
                position_id=position.id,
                short_introduction=intro,
                relevant_skills=payload.get("relevant_skills")
                or [s.skill.name for s in student.skills if s.skill],
                portfolio_link=portfolio_link or student.portfolio_url or student.github_url,
                certificate_ids=payload.get("certificate_ids") or [],
                status="Pending",
            )
            db.session.add(application)
        db.session.flush()

        create_notification(
            user_id=user.id,
            title="Application Submitted",
            message=f"Your application for '{position.title}' at {club.name} was submitted.",
            notif_type="application_submitted",
            related_entity_type="application",
            related_entity_id=application.id,
        )
        if club.club_head and club.club_head.user_id:
            create_notification(
                user_id=club.club_head.user_id,
                title=f"New Applicant for {club.name}",
                message=f"{user.full_name} applied for '{position.title}'.",
                notif_type="new_application",
                related_entity_type="application",
                related_entity_id=application.id,
            )
        else:
            notify_admins(
                title=f"New Club Application: {club.name}",
                message=f"{user.full_name} applied for '{position.title}' at {club.name}.",
                notif_type="new_application",
                related_entity_type="application",
                related_entity_id=application.id,
            )

        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Could not submit application"}), 500

    leader_email = get_club_leader_email(club)
    routing_group = "club_database"
    routing_note = f"Routed to club coordinator ({leader_email})" if leader_email else "Club coordinator"
    if not leader_email:
        resolved_email, routing_group, routing_note = resolve_coordinator_email(
            category=club.category,
            title=club.name,
            skills=application.relevant_skills or [],
            club=club,
        )
        leader_email = resolved_email

    leader_email_sent = False
    leader_email_status = routing_note
    if leader_email:
        skills_text = ", ".join(application.relevant_skills or []) or "Not specified"
        leader_email_sent, leader_email_status = send_and_log_opportunity_email(
            opp_app_id=None,
            to_email=leader_email,
            recipient_role="coordinator",
            category=club.category,
            routing_group=routing_group,
            subject=f"New Club Application: {user.full_name} for {position.title} ({club.name})",
            body_text=(
                f"Hello {club.leader_name or 'Club Coordinator'},\n\n"
                f"A student applied for '{position.title}' in {club.name} on Club Connect:\n\n"
                f"Student Name: {user.full_name}\n"
                f"Email: {user.email}\n"
                f"Department: {student.department or 'N/A'}\n"
                f"Academic Year: {student.academic_year or 'N/A'}\n"
                f"Skills: {skills_text}\n"
                f"Portfolio/Showcase: {application.portfolio_link or 'N/A'}\n\n"
                f"Introduction:\n{application.short_introduction}\n\n"
                f"Log in to Club Connect to review and shortlist applicants.\n"
            ),
            reply_to=user.email,
        )

    student_email_sent, student_email_status = send_and_log_opportunity_email(
        opp_app_id=None,
        to_email=user.email,
        recipient_role="student",
        category=club.category,
        routing_group="student_confirmation",
        subject=f"Application Confirmed: {position.title} at {club.name} — Club Connect",
        body_text=(
            f"Hello {user.full_name},\n\n"
            f"Your application for '{position.title}' at {club.name} has been received.\n"
            f"Current status: {application.status}\n"
            f"We will email you when the club coordinator reviews your application.\n"
        ),
    )
    db.session.commit()

    return jsonify(
        {
            "message": "Application submitted successfully",
            "application": application.to_dict(include_reviews=True),
            "routing_group": routing_group,
            "leader_email": leader_email,
            "leader_email_sent": leader_email_sent,
            "leader_email_status": leader_email_status,
            "student_email_sent": student_email_sent,
            "student_email_status": student_email_status,
        }
    ), 201


@applications_bp.get("/my")
@roles_required("student")
def my_applications():
    user = get_current_user()
    apps = (
        Application.query.filter_by(student_profile_id=user.student_profile.id)
        .order_by(Application.applied_at.desc())
        .all()
    )
    return jsonify({"applications": [a.to_dict(include_reviews=True) for a in apps]}), 200


@applications_bp.get("/club/<int:club_id>")
@roles_required("club_head", "admin")
def club_applications(club_id: int):
    user = get_current_user()
    club = Club.query.get_or_404(club_id)
    if not user_owns_club(user, club):
        return jsonify({"error": "Forbidden"}), 403

    status = (request.args.get("status") or "").strip()
    skill_filter = (request.args.get("skill") or "").strip().lower()
    search = (request.args.get("search") or "").strip().lower()
    position_id = request.args.get("position_id", type=int)

    query = Application.query.filter_by(club_id=club.id)
    if status in APPLICATION_STATUSES:
        query = query.filter(Application.status == status)
    if position_id:
        query = query.filter(Application.position_id == position_id)

    apps = query.order_by(Application.applied_at.desc()).all()
    result = []
    for app in apps:
        serialized = app.to_dict(include_student=True, include_reviews=True)
        student = serialized.get("student") or {}
        if search:
            haystack = f"{student.get('full_name', '')} {student.get('email', '')} {student.get('department', '')}".lower()
            if search not in haystack:
                continue
        if skill_filter:
            stu_skills = [s["skill_name"].lower() for s in student.get("skills", []) if s.get("skill_name")]
            app_skills = [str(s).lower() for s in (app.relevant_skills or [])]
            if not any(skill_filter in sk for sk in stu_skills + app_skills):
                continue
        result.append(serialized)

    return jsonify({"applications": result}), 200


@applications_bp.get("/<int:app_id>")
@roles_required("student", "club_head", "admin")
def get_application(app_id: int):
    user = get_current_user()
    app = Application.query.get_or_404(app_id)
    if user.role == "student" and app.student_profile_id != user.student_profile.id:
        return jsonify({"error": "Forbidden"}), 403
    if user.role == "club_head" and not user_owns_club(user, app.club):
        return jsonify({"error": "Forbidden"}), 403

    return jsonify(
        {"application": app.to_dict(include_student=True, include_reviews=True)}
    ), 200


@applications_bp.patch("/<int:app_id>/status")
@roles_required("student", "club_head", "admin")
def update_application_status(app_id: int):
    user = get_current_user()
    app = Application.query.get_or_404(app_id)
    payload = request.get_json(silent=True) or {}
    new_status = (payload.get("status") or "").strip()
    comments = (payload.get("internal_comments") or payload.get("comments") or "").strip() or None
    rating = payload.get("rating")

    if new_status not in APPLICATION_STATUSES:
        return jsonify({"error": f"status must be one of {APPLICATION_STATUSES}"}), 400

    # Student can only withdraw their own non-final application
    if user.role == "student":
        if app.student_profile_id != user.student_profile.id:
            return jsonify({"error": "Forbidden"}), 403
        if new_status != "Withdrawn":
            return jsonify({"error": "Students can only withdraw applications"}), 403
        if app.status in {"Selected", "Rejected", "Withdrawn"}:
            return jsonify({"error": f"Cannot withdraw an application that is {app.status}"}), 400
    else:
        if not user_owns_club(user, app.club):
            return jsonify({"error": "You can only review applications for your assigned club"}), 403

    previous_status = app.status
    position = app.position
    club = app.club

    try:
        if new_status == "Selected" and previous_status != "Selected":
            if (position.filled_slots or 0) >= (position.total_slots or 0):
                return jsonify({"error": "All slots for this position are already filled"}), 400
            position.filled_slots = (position.filled_slots or 0) + 1
            if position.filled_slots >= position.total_slots:
                position.status = "Filled"
        elif previous_status == "Selected" and new_status != "Selected":
            position.filled_slots = max(0, (position.filled_slots or 1) - 1)
            if position.status == "Filled" and position.filled_slots < position.total_slots:
                position.status = "Open"

        app.status = new_status
        if new_status == "Selected" and app.student_profile:
            sync_student_achievements(app.student_profile, commit=False)

        if user.role in {"club_head", "admin"}:
            db.session.add(
                ApplicationReview(
                    application_id=app.id,
                    reviewer_id=user.id,
                    decision=new_status,
                    internal_comments=comments,
                    rating=int(rating) if rating is not None else None,
                )
            )
            create_notification(
                user_id=app.student_profile.user_id,
                title=f"Application {new_status}",
                message=f"Your application for '{position.title}' at {club.name} is now {new_status}.",
                notif_type=f"application_{new_status.lower().replace(' ', '_')}",
                related_entity_type="application",
                related_entity_id=app.id,
            )
        elif new_status == "Withdrawn" and club.club_head and club.club_head.user_id:
            create_notification(
                user_id=club.club_head.user_id,
                title="Application Withdrawn",
                message=f"{user.full_name} withdrew their application for '{position.title}'.",
                notif_type="application_withdrawn",
                related_entity_type="application",
                related_entity_id=app.id,
            )

        log_audit(
            actor_id=user.id,
            action="application_status_updated",
            target_type="application",
            target_id=app.id,
            details={"from": previous_status, "to": new_status},
            ip_address=get_client_ip(),
        )
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Failed to update application status"}), 500

    if user.role in {"club_head", "admin"} and app.student_profile and app.student_profile.user:
        send_email(
            app.student_profile.user.email,
            f"Application {new_status}: {position.title} at {club.name}",
            (
                f"Hello {app.student_profile.user.full_name},\n\n"
                f"Your application for '{position.title}' at {club.name} has been updated to: {new_status}.\n"
                + (f"Reviewer comments: {comments}\n" if comments else "")
            ),
        )
    elif new_status == "Withdrawn":
        leader_email = get_club_leader_email(club)
        if leader_email:
            send_email(
                leader_email,
                f"Application Withdrawn: {user.full_name} ({club.name})",
                (
                    f"Hello {club.leader_name or 'Club Leader'},\n\n"
                    f"{user.full_name} ({user.email}) withdrew their application for '{position.title}' in {club.name}.\n"
                ),
            )

    return jsonify(
        {
            "message": f"Application updated to {new_status}",
            "application": app.to_dict(include_student=True, include_reviews=True),
        }
    ), 200
