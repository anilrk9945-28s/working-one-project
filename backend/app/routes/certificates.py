import os
from datetime import datetime, timezone
from flask import Blueprint, current_app, jsonify, request, send_from_directory
from app.extensions import db
from app.middleware.auth import get_client_ip, get_current_user, roles_required
from app.models import Application, Certificate, Club, Skill
from app.services.achievement_service import sync_student_achievements
from app.services.audit_service import log_audit
from app.services.email_service import send_email
from app.services.notification_service import create_notification, notify_admins
from app.utils.files import save_certificate_file
from app.utils.validators import parse_iso_date

certificates_bp = Blueprint("certificates", __name__)


@certificates_bp.post("")
@roles_required("student")
def upload_certificate():
    user = get_current_user()
    profile = user.student_profile

    if "file" not in request.files:
        return jsonify({"error": "Certificate file (PDF, JPG, JPEG, PNG) is required"}), 400

    file = request.files["file"]
    title = (request.form.get("title") or request.form.get("certificate_name") or "").strip()
    issuing_org = (request.form.get("issuing_organization") or "").strip()
    related_skill = (request.form.get("related_skill") or "").strip()
    issue_date = parse_iso_date(request.form.get("issue_date"))

    if not title or not issuing_org or not related_skill or not issue_date:
        return jsonify(
            {
                "error": "title, issuing_organization, related_skill, and valid issue_date (YYYY-MM-DD) are required"
            }
        ), 400

    try:
        stored_name, original_name, size_bytes, mime_type = save_certificate_file(
            file, current_app.config["UPLOAD_FOLDER"]
        )
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception:
        return jsonify({"error": "Failed to store certificate file"}), 500

    matched_skill = Skill.query.filter(Skill.name.ilike(related_skill)).first()
    cert = Certificate(
        student_profile_id=profile.id,
        skill_id=matched_skill.id if matched_skill else None,
        related_skill_name=related_skill,
        title=title,
        issuing_organization=issuing_org,
        issue_date=issue_date,
        file_path=stored_name,
        original_filename=original_name,
        mime_type=mime_type,
        file_size_bytes=size_bytes,
        verification_status="Pending",
    )
    db.session.add(cert)
    db.session.flush()

    notify_admins(
        title="New Certificate Review Request",
        message=f"{user.full_name} uploaded '{title}' for {related_skill} verification.",
        notif_type="certificate_review",
        related_entity_type="certificate",
        related_entity_id=cert.id,
    )
    db.session.commit()
    return jsonify({"message": "Certificate uploaded and queued for review", "certificate": cert.to_dict()}), 201


@certificates_bp.get("")
@roles_required("student", "club_head", "admin")
def list_certificates():
    user = get_current_user()
    status_filter = (request.args.get("status") or "").strip()

    if user.role == "student":
        query = Certificate.query.filter_by(student_profile_id=user.student_profile.id)
    elif user.role == "club_head":
        # Club heads can view certificates of applicants to their assigned clubs
        my_club_ids = [c.id for c in (user.club_head_profile.clubs if user.club_head_profile else [])]
        applicant_student_ids = [
            app.student_profile_id
            for app in Application.query.filter(Application.club_id.in_(my_club_ids)).all()
        ] if my_club_ids else []
        if not applicant_student_ids:
            return jsonify({"certificates": []}), 200
        query = Certificate.query.filter(Certificate.student_profile_id.in_(applicant_student_ids))
    else:
        query = Certificate.query

    if status_filter in {"Pending", "Verified", "Rejected"}:
        query = query.filter(Certificate.verification_status == status_filter)

    certs = query.order_by(Certificate.created_at.desc()).all()
    return jsonify({"certificates": [c.to_dict() for c in certs]}), 200


@certificates_bp.get("/<int:cert_id>/file")
@roles_required("student", "club_head", "admin")
def download_certificate_file(cert_id: int):
    user = get_current_user()
    cert = Certificate.query.get_or_404(cert_id)

    if user.role == "student" and cert.student_profile_id != user.student_profile.id:
        return jsonify({"error": "Forbidden"}), 403
    if user.role == "club_head":
        my_club_ids = [c.id for c in (user.club_head_profile.clubs if user.club_head_profile else [])]
        has_applicant = Application.query.filter(
            Application.club_id.in_(my_club_ids),
            Application.student_profile_id == cert.student_profile_id,
        ).first()
        if not has_applicant:
            return jsonify({"error": "Forbidden"}), 403

    upload_dir = current_app.config["UPLOAD_FOLDER"]
    full_path = os.path.join(upload_dir, cert.file_path)
    if not os.path.isfile(full_path):
        return jsonify({"error": "Certificate file missing on server"}), 404

    return send_from_directory(
        upload_dir,
        cert.file_path,
        mimetype=cert.mime_type,
        as_attachment=False,
        download_name=cert.original_filename,
    )


@certificates_bp.patch("/<int:cert_id>/review")
@roles_required("admin")
def review_certificate(cert_id: int):
    user = get_current_user()
    cert = Certificate.query.get_or_404(cert_id)
    payload = request.get_json(silent=True) or {}
    decision = (payload.get("status") or payload.get("verification_status") or "").strip()
    notes = (payload.get("review_notes") or "").strip() or None

    if decision not in {"Verified", "Rejected"}:
        return jsonify({"error": "status must be 'Verified' or 'Rejected'"}), 400

    cert.verification_status = decision
    cert.reviewed_by = user.id
    cert.review_notes = notes
    cert.reviewed_at = datetime.now(timezone.utc).replace(tzinfo=None)

    if cert.student_profile:
        if decision == "Verified":
            sync_student_achievements(cert.student_profile, commit=False)
        create_notification(
            user_id=cert.student_profile.user_id,
            title=f"Certificate {decision}",
            message=f"Your certificate '{cert.title}' was marked as {decision}."
            + (f" Notes: {notes}" if notes else ""),
            notif_type="certificate_verified" if decision == "Verified" else "certificate_rejected",
            related_entity_type="certificate",
            related_entity_id=cert.id,
        )

    log_audit(
        actor_id=user.id,
        action=f"certificate_{decision.lower()}",
        target_type="certificate",
        target_id=cert.id,
        details={"title": cert.title, "notes": notes},
        ip_address=get_client_ip(),
    )
    db.session.commit()
    if cert.student_profile and cert.student_profile.user:
        send_email(
            cert.student_profile.user.email,
            f"Certificate {decision}: {cert.title} — Club Connect",
            (
                f"Hello {cert.student_profile.user.full_name},\n\n"
                f"Your certificate '{cert.title}' ({cert.related_skill_name}) has been marked as {decision}.\n"
                + (f"Reviewer notes: {notes}\n" if notes else "")
            ),
        )
    return jsonify({"message": f"Certificate {decision}", "certificate": cert.to_dict()}), 200
