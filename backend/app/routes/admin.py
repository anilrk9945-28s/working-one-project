from collections import Counter
from datetime import date, datetime, timedelta, timezone
from flask import Blueprint, jsonify, request
from app.extensions import db
from app.middleware.auth import get_client_ip, get_current_user, roles_required
from app.models import (
    Application,
    AuditLog,
    Certificate,
    Club,
    ClubHeadProfile,
    ClubRequirement,
    EmailNotificationLog,
    LoginHistory,
    Opportunity,
    OpportunityApplication,
    Report,
    StudentProfile,
    User,
)
from app.services.audit_service import log_audit
from app.services.club_leader_service import assign_manual_leader_email
from app.services.email_service import (
    get_delivery_mode,
    is_mail_test_mode,
    is_smtp_configured,
    send_email,
    verify_smtp_connection,
)
from app.services.notification_service import create_notification
from app.utils.validators import paginate_query

admin_bp = Blueprint("admin", __name__)


@admin_bp.get("/dashboard")
@roles_required("admin")
def admin_dashboard():
    total_students = User.query.filter_by(role="student").count()
    total_club_heads = User.query.filter_by(role="club_head").count()
    total_clubs = Club.query.count()
    pending_clubs = Club.query.filter_by(approval_status="Pending").count()
    total_applications = Application.query.count()
    pending_certificates = Certificate.query.filter_by(verification_status="Pending").count()
    open_reports = Report.query.filter(Report.status.in_(["Open", "In Review"])).count()
    expired_opportunities = Opportunity.query.filter(
        Opportunity.registration_deadline < date.today()
    ).count()

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    cutoff_24h = now - timedelta(hours=24)
    cutoff_7d = now - timedelta(days=7)
    new_users_today = User.query.filter(
        User.role == "student", User.created_at >= cutoff_24h
    ).count()
    new_users_logged_in_today = User.query.filter(
        User.role == "student",
        User.created_at >= cutoff_7d,
        User.last_login_at >= cutoff_24h,
    ).count()
    active_logged_in_today = User.query.filter(
        User.last_login_at >= cutoff_24h
    ).count()
    total_login_sessions = LoginHistory.query.count()

    # Analytics
    apps = Application.query.all()
    app_status_counts = Counter(a.status for a in apps)
    club_app_counts = Counter(a.club.name for a in apps if a.club)
    popular_clubs = [
        {"club_name": name, "applications": count}
        for name, count in club_app_counts.most_common(6)
    ]

    req_skill_counts = Counter(
        req.skill.name for req in ClubRequirement.query.all() if req.skill
    )
    most_requested_skills = [
        {"skill_name": name, "club_count": count}
        for name, count in req_skill_counts.most_common(8)
    ]

    dept_counts = Counter(
        s.department for s in StudentProfile.query.all() if s.department
    )
    active_departments = [
        {"department": dept, "students": count}
        for dept, count in dept_counts.most_common(6)
    ]

    opp_cat_counts = Counter(o.category for o in Opportunity.query.all() if o.category)
    popular_opportunity_categories = [
        {"category": cat, "count": count}
        for cat, count in opp_cat_counts.most_common(6)
    ]

    selected_count = app_status_counts.get("Selected", 0)
    decided_count = selected_count + app_status_counts.get("Rejected", 0)
    selection_rate = round((selected_count / decided_count) * 100, 1) if decided_count else 0.0

    return jsonify(
        {
            "summary": {
                "total_students": total_students,
                "total_club_heads": total_club_heads,
                "total_clubs": total_clubs,
                "pending_clubs": pending_clubs,
                "total_applications": total_applications,
                "pending_certificates": pending_certificates,
                "open_reports": open_reports,
                "expired_opportunities": expired_opportunities,
                "selection_rate_percentage": selection_rate,
                "new_users_today": new_users_today,
                "new_users_logged_in_today": new_users_logged_in_today,
                "active_logged_in_today": active_logged_in_today,
                "total_login_sessions": total_login_sessions,
            },
            "analytics": {
                "popular_clubs": popular_clubs,
                "most_requested_skills": most_requested_skills,
                "application_statistics": dict(app_status_counts),
                "active_departments": active_departments,
                "popular_opportunity_categories": popular_opportunity_categories,
            },
        }
    ), 200


@admin_bp.get("/users")
@roles_required("admin")
def list_users():
    role = (request.args.get("role") or "").strip()
    search = (request.args.get("search") or "").strip()
    query = User.query
    if role in {"student", "club_head", "admin"}:
        query = query.filter(User.role == role)
    if search:
        query = query.filter(
            (User.full_name.ilike(f"%{search}%")) | (User.email.ilike(f"%{search}%"))
        )
    items, meta = paginate_query(query.order_by(User.created_at.desc()))
    users_data = []
    for u in items:
        d = u.to_dict()
        if u.club_head_profile:
            d["club_head_profile_id"] = u.club_head_profile.id
            d["assigned_clubs"] = [{"id": c.id, "name": c.name} for c in u.club_head_profile.clubs]
        users_data.append(d)
    return jsonify({"users": users_data, "pagination": meta}), 200


@admin_bp.patch("/users/<int:user_id>")
@roles_required("admin")
def update_user_admin(user_id: int):
    actor = get_current_user()
    target = User.query.get_or_404(user_id)
    payload = request.get_json(silent=True) or {}

    if "is_active" in payload:
        if target.id == actor.id and not bool(payload["is_active"]):
            return jsonify({"error": "Cannot deactivate your own admin account"}), 400
        target.is_active = bool(payload["is_active"])

    if "role" in payload:
        new_role = payload["role"]
        # Prevent casual escalation to admin via HTTP user update; admin provisioning is CLI-only
        if new_role not in {"student", "club_head"}:
            return jsonify({"error": "Role can only be set to 'student' or 'club_head'"}), 400
        if target.role == "admin":
            return jsonify({"error": "Cannot downgrade an admin via this endpoint"}), 400
        target.role = new_role
        if new_role == "club_head" and not target.club_head_profile:
            db.session.add(
                ClubHeadProfile(
                    user_id=target.id,
                    department=payload.get("department"),
                    designation=payload.get("designation") or "Club Lead",
                )
            )

    log_audit(
        actor_id=actor.id,
        action="admin_user_updated",
        target_type="user",
        target_id=target.id,
        details={"is_active": target.is_active, "role": target.role},
        ip_address=get_client_ip(),
    )
    db.session.commit()
    return jsonify({"message": "User updated", "user": target.to_dict()}), 200


@admin_bp.patch("/clubs/<int:club_id>/approve")
@roles_required("admin")
def approve_or_reject_club(club_id: int):
    actor = get_current_user()
    club = Club.query.get_or_404(club_id)
    payload = request.get_json(silent=True) or {}
    decision = (payload.get("approval_status") or "").strip()

    if decision not in {"Approved", "Rejected", "Pending"}:
        return jsonify({"error": "approval_status must be Approved, Rejected, or Pending"}), 400

    club.approval_status = decision

    raw_leader_email = (
        payload.get("leader_email")
        if "leader_email" in payload
        else payload.get("club_head_email")
    )
    if raw_leader_email is not None or "leader_name" in payload:
        email_err = assign_manual_leader_email(
            club,
            raw_leader_email,
            leader_name=payload.get("leader_name"),
            allow_promote_existing_user=True,
        )
        if email_err:
            return jsonify({"error": email_err}), 400
    elif "club_head_user_id" in payload and payload["club_head_user_id"]:
        head_user = User.query.get_or_404(int(payload["club_head_user_id"]))
        if head_user.role == "student":
            head_user.role = "club_head"
        if not head_user.club_head_profile:
            head_profile = ClubHeadProfile(user_id=head_user.id, designation="Club Head")
            db.session.add(head_profile)
            db.session.flush()
        else:
            head_profile = head_user.club_head_profile
        club.club_head_id = head_profile.id
        club.leader_email = head_user.email
        club.leader_name = head_user.full_name

    if club.club_head and club.club_head.user_id:
        create_notification(
            user_id=club.club_head.user_id,
            title=f"Club {decision}: {club.name}",
            message=f"Administrators updated '{club.name}' approval status to {decision}.",
            notif_type="club_approval",
            related_entity_type="club",
            related_entity_id=club.id,
        )

    log_audit(
        actor_id=actor.id,
        action=f"club_{decision.lower()}",
        target_type="club",
        target_id=club.id,
        details={"club_head_id": club.club_head_id, "leader_email": club.leader_email},
        ip_address=get_client_ip(),
    )
    db.session.commit()

    target_email = club.leader_email or (
        club.club_head.user.email if club.club_head and club.club_head.user else None
    )
    email_sent, email_status = (False, "No leader email set")
    if target_email:
        email_sent, email_status = send_email(
            target_email,
            f"Club {decision}: {club.name} — Club Connect",
            (
                f"Hello {club.leader_name or 'Club Leader'},\n\n"
                f"'{club.name}' is now marked as {decision} on Club Connect, and your email ({target_email}) is set as the club leader contact.\n"
                f"You will receive email notifications whenever students apply for positions in {club.name}.\n"
            ),
        )

    return jsonify(
        {
            "message": f"Club {decision}",
            "club": club.to_dict(include_details=True),
            "email_sent": email_sent,
            "email_status": email_status,
        }
    ), 200


@admin_bp.get("/email-status")
@roles_required("admin")
def email_configuration_status():
    from flask import current_app

    verify = request.args.get("verify", "false").lower() in {"1", "true", "yes"}
    payload = {
        "smtp_configured": is_smtp_configured(),
        "mail_test_mode": is_mail_test_mode(),
        "delivery_mode": get_delivery_mode(),
        "mail_server": current_app.config.get("MAIL_SERVER") or None,
        "mail_port": current_app.config.get("MAIL_PORT"),
        "mail_use_tls": bool(current_app.config.get("MAIL_USE_TLS", True)),
        "mail_use_ssl": bool(current_app.config.get("MAIL_USE_SSL", False)),
        "mail_username": current_app.config.get("MAIL_USERNAME") or None,
        "mail_from": current_app.config.get("MAIL_FROM")
        or current_app.config.get("MAIL_DEFAULT_SENDER")
        or None,
    }
    if verify:
        ok, msg = verify_smtp_connection()
        payload["smtp_verified"] = ok
        payload["smtp_verify_message"] = msg
    return jsonify(payload), 200


@admin_bp.post("/test-email")
@roles_required("admin")
def send_test_email():
    payload = request.get_json(silent=True) or {}
    to_email = (payload.get("to_email") or "").strip()
    if not to_email:
        return jsonify({"error": "to_email is required"}), 400
    sent, status_msg = send_email(
        to_email,
        "Club Connect — SMTP Email Test",
        "Your Club Connect SMTP email delivery is working! Club coordinators and students will receive live notifications here.",
    )
    code = 200 if sent else 400
    return jsonify(
        {
            "email_sent": sent,
            "email_status": status_msg,
            "mail_test_mode": is_mail_test_mode(),
            "delivery_mode": get_delivery_mode(),
        }
    ), code


@admin_bp.get("/email-notifications")
@roles_required("admin")
def list_email_notification_logs():
    status = (request.args.get("status") or "").strip().lower()
    query = EmailNotificationLog.query
    if status in {"sent", "failed", "test_mode", "pending"}:
        query = query.filter(EmailNotificationLog.status == status)
    items, meta = paginate_query(
        query.order_by(EmailNotificationLog.last_attempt_at.desc()), default_per_page=25
    )
    return jsonify(
        {
            "notifications": [n.to_dict() for n in items],
            "pagination": meta,
            "failed_count": EmailNotificationLog.query.filter_by(status="failed").count(),
        }
    ), 200


@admin_bp.post("/email-notifications/<int:log_id>/retry")
@roles_required("admin")
def retry_email_notification(log_id: int):
    actor = get_current_user()
    log_row = db.session.get(EmailNotificationLog, log_id)
    if not log_row:
        return jsonify({"error": "Email notification record not found"}), 404
    if log_row.status == "sent":
        return jsonify({"message": "Notification was already delivered.", "notification": log_row.to_dict()}), 200

    sent, status_msg = send_email(
        log_row.recipient_email,
        log_row.subject,
        log_row.body_text,
        reply_to=log_row.reply_to,
    )
    log_row.retry_count = (log_row.retry_count or 0) + 1
    log_row.last_attempt_at = datetime.now(timezone.utc).replace(tzinfo=None)
    if sent:
        log_row.status = "sent"
        log_row.error_message = None
    elif is_mail_test_mode():
        log_row.status = "test_mode"
        log_row.error_message = status_msg[:300]
    else:
        log_row.status = "failed"
        log_row.error_message = status_msg[:300]

    if log_row.opportunity_application_id:
        opp_app = db.session.get(OpportunityApplication, log_row.opportunity_application_id)
        if opp_app:
            if log_row.recipient_role == "coordinator":
                opp_app.coordinator_email_sent = sent
                opp_app.coordinator_email_status = status_msg[:250]
            elif log_row.recipient_role == "student":
                opp_app.student_email_sent = sent
                opp_app.student_email_status = status_msg[:250]

    log_audit(
        actor_id=actor.id,
        action="email_notification_retried",
        target_type="email_notification_log",
        target_id=log_row.id,
        details={"sent": sent, "recipient": log_row.recipient_email},
        ip_address=get_client_ip(),
    )
    db.session.commit()
    return jsonify(
        {
            "email_sent": sent,
            "email_status": status_msg,
            "mail_test_mode": is_mail_test_mode(),
            "notification": log_row.to_dict(),
        }
    ), (200 if sent else 400)


@admin_bp.delete("/opportunities/expired")
@roles_required("admin")
def purge_expired_opportunities():
    actor = get_current_user()
    expired = Opportunity.query.filter(Opportunity.registration_deadline < date.today()).all()
    count = len(expired)
    for opp in expired:
        db.session.delete(opp)
    log_audit(
        actor_id=actor.id,
        action="expired_opportunities_removed",
        target_type="opportunity",
        details={"removed_count": count},
        ip_address=get_client_ip(),
    )
    db.session.commit()
    return jsonify({"message": f"Removed {count} expired opportunities", "removed": count}), 200


@admin_bp.get("/reports")
@roles_required("admin")
def list_reports():
    status = (request.args.get("status") or "").strip()
    query = Report.query
    if status in {"Open", "In Review", "Resolved", "Dismissed"}:
        query = query.filter(Report.status == status)
    items, meta = paginate_query(query.order_by(Report.created_at.desc()))
    return jsonify({"reports": [r.to_dict() for r in items], "pagination": meta}), 200


@admin_bp.patch("/reports/<int:report_id>")
@roles_required("admin")
def resolve_report(report_id: int):
    actor = get_current_user()
    report = Report.query.get_or_404(report_id)
    payload = request.get_json(silent=True) or {}
    status = (payload.get("status") or "").strip()
    notes = (payload.get("resolution_notes") or "").strip() or None

    if status not in {"Open", "In Review", "Resolved", "Dismissed"}:
        return jsonify({"error": "Invalid report status"}), 400

    report.status = status
    report.resolution_notes = notes
    if status in {"Resolved", "Dismissed"}:
        report.resolved_by = actor.id
        report.resolved_at = datetime.now(timezone.utc).replace(tzinfo=None)

    create_notification(
        user_id=report.reporter_id,
        title=f"Report {status}",
        message=f"Your report '{report.subject}' is now {status}."
        + (f" Resolution: {notes}" if notes else ""),
        notif_type="report_update",
        related_entity_type="report",
        related_entity_id=report.id,
    )
    log_audit(
        actor_id=actor.id,
        action="report_updated",
        target_type="report",
        target_id=report.id,
        details={"status": status},
        ip_address=get_client_ip(),
    )
    db.session.commit()
    return jsonify({"message": "Report updated", "report": report.to_dict()}), 200


@admin_bp.get("/audit-logs")
@roles_required("admin")
def list_audit_logs():
    items, meta = paginate_query(AuditLog.query.order_by(AuditLog.created_at.desc()), default_per_page=30)
    return jsonify({"audit_logs": [a.to_dict() for a in items], "pagination": meta}), 200
