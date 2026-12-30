import hashlib
import os
import secrets
from datetime import datetime, timedelta, timezone
from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import (
    create_access_token,
    get_jwt,
    jwt_required,
)
from sqlalchemy.exc import SQLAlchemyError
from app.extensions import db
from app.middleware.auth import get_client_ip, get_current_user, roles_required
from app.middleware.rate_limit import rate_limit
from app.models import LoginHistory, Notification, RevokedToken, StudentProfile, User
from app.services.audit_service import log_audit
from app.services.email_service import (
    is_smtp_configured,
    send_and_log_opportunity_email,
)
from app.services.notification_service import create_notification
from app.utils.errors import db_error_response
from app.utils.validators import normalize_email

auth_bp = Blueprint("auth", __name__)


def _get_google_client_id() -> str:
    return (
        current_app.config.get("GOOGLE_CLIENT_ID")
        or os.getenv("GOOGLE_CLIENT_ID")
        or ""
    ).strip()


def _verify_google_id_token(credential: str, client_id: str) -> dict:
    """Verify a Google Identity Services ID token and return its claims."""
    from google.auth.transport import requests as google_requests
    from google.oauth2 import id_token

    claims = id_token.verify_oauth2_token(
        credential,
        google_requests.Request(),
        client_id,
    )
    if claims.get("iss") not in {"accounts.google.com", "https://accounts.google.com"}:
        raise ValueError("Invalid token issuer")
    return claims


def _send_welcome_email(user: User, department: str | None = None) -> tuple[bool, str]:
    sent, status_msg = send_and_log_opportunity_email(
        opp_app_id=None,
        to_email=user.email,
        recipient_role="student",
        category="Account",
        routing_group="welcome_email",
        subject="Welcome to Club Connect — Your Skill & Opportunity Hub",
        body_text=(
            f"Hello {user.full_name},\n\n"
            f"Welcome to Club Connect! Your student account is ready.\n\n"
            f"Next steps:\n"
            f"1. Complete your profile, interests, and department ({department or 'your domain'}).\n"
            f"2. Add your skills (coding, architecture, design & craft, dance, robotics, sports, etc.).\n"
            f"3. Explore recommended college clubs and out-of-college career opportunities.\n"
        ),
    )
    db.session.commit()
    return sent, status_msg


def _send_login_notification_email(user: User, method: str = "Email & Password") -> tuple[bool, str]:
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    ip = get_client_ip() or "unknown"
    sent, status_msg = send_and_log_opportunity_email(
        opp_app_id=None,
        to_email=user.email,
        recipient_role=user.role,
        category="Account",
        routing_group="login_notification",
        subject="New Login to Your Club Connect Account",
        body_text=(
            f"Hello {user.full_name},\n\n"
            f"Your Club Connect account ({user.email}) was just signed in.\n\n"
            f"Method: {method}\n"
            f"Time: {now_str}\n"
            f"IP Address: {ip}\n\n"
            f"If this was you, no action is needed. If you didn't sign in, please reset your password right away.\n"
        ),
    )
    db.session.commit()
    return sent, status_msg


@auth_bp.get("/config")
def auth_config():
    client_id = _get_google_client_id()
    return jsonify(
        {
            "google_enabled": bool(client_id),
            "google_client_id": client_id or None,
            "smtp_configured": is_smtp_configured(),
        }
    ), 200


def _serialize_user_with_profile(user: User) -> dict:
    data = user.to_dict()
    if user.role == "student" and user.student_profile:
        data["student_profile"] = user.student_profile.to_dict(include_relations=True)
    elif user.role == "club_head" and user.club_head_profile:
        data["club_head_profile"] = user.club_head_profile.to_dict()
        data["assigned_clubs"] = [c.to_dict() for c in user.club_head_profile.clubs]
    return data


@auth_bp.post("/register")
@rate_limit(max_requests=15, window_seconds=60, key_prefix="register")
def register():
    payload = request.get_json(silent=True) or {}

    requested_role = (payload.get("role") or "student").strip().lower()
    if requested_role != "student":
        return jsonify(
            {
                "error": "Self-registration is strictly limited to Student accounts.",
                "code": "ROLE_NOT_ALLOWED",
            }
        ), 403

    email, email_err = normalize_email(payload.get("email"))
    if email_err:
        return jsonify({"error": email_err}), 400

    full_name = (payload.get("full_name") or "").strip()
    password = payload.get("password") or ""
    if len(full_name) < 2:
        return jsonify({"error": "Full name must be at least 2 characters"}), 400
    if len(password) < 8:
        return jsonify({"error": "Password must be at least 8 characters"}), 400

    try:
        if User.query.filter_by(email=email).first():
            return jsonify({"error": "An account with this email already exists"}), 409

        now = datetime.now(timezone.utc).replace(tzinfo=None)
        user = User(
            email=email,
            full_name=full_name,
            role="student",
            is_active=True,
            last_login_at=now,
            login_count=1,
        )
        user.set_password(password)
        db.session.add(user)
        db.session.flush()

        profile = StudentProfile(
            user_id=user.id,
            phone=(payload.get("phone") or "").strip() or None,
            college=(payload.get("college") or "").strip() or None,
            department=(payload.get("department") or "").strip() or None,
            academic_year=(payload.get("academic_year") or "").strip() or None,
        )
        db.session.add(profile)
        db.session.add(
            LoginHistory(user_id=user.id, logged_in_at=now, ip_address=get_client_ip())
        )
        create_notification(
            user_id=user.id,
            title="Welcome to Club Connect!",
            message="Your student account is ready. Complete your skills profile to get personalized club matches.",
            notif_type="welcome",
            related_entity_type="user",
            related_entity_id=user.id,
        )
        log_audit(
            actor_id=user.id,
            action="student_registered",
            target_type="user",
            target_id=user.id,
            ip_address=get_client_ip(),
        )
        db.session.commit()
    except SQLAlchemyError as exc:
        db.session.rollback()
        return db_error_response(exc)
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Registration failed due to a server error"}), 500

    access_token = create_access_token(
        identity=str(user.id), additional_claims={"role": user.role}
    )
    welcome_sent, welcome_status = _send_welcome_email(user, profile.department)
    return jsonify(
        {
            "message": "Registration successful",
            "access_token": access_token,
            "user": _serialize_user_with_profile(user),
            "welcome_email_sent": welcome_sent,
            "welcome_email_status": welcome_status,
        }
    ), 201


@auth_bp.post("/login")
@rate_limit(max_requests=25, window_seconds=60, key_prefix="login")
def login():
    payload = request.get_json(silent=True) or {}
    email, email_err = normalize_email(payload.get("email"))
    password = payload.get("password") or ""

    if email_err or not password:
        return jsonify({"error": "Valid email and password are required"}), 400

    try:
        user = User.query.filter_by(email=email).first()
    except SQLAlchemyError as exc:
        return db_error_response(exc)
    if not user or not user.check_password(password):
        return jsonify({"error": "Invalid email or password"}), 401

    if not user.is_active:
        return jsonify({"error": "Account has been deactivated. Contact an administrator."}), 403

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    user.last_login_at = now
    user.login_count = (user.login_count or 0) + 1
    db.session.add(
        LoginHistory(user_id=user.id, logged_in_at=now, ip_address=get_client_ip())
    )
    if Notification.query.filter_by(user_id=user.id).count() == 0:
        create_notification(
            user_id=user.id,
            title="Welcome to Club Connect!",
            message="Explore campus clubs, add your skills, and apply for open positions.",
            notif_type="welcome",
            related_entity_type="user",
            related_entity_id=user.id,
        )
    db.session.commit()

    access_token = create_access_token(
        identity=str(user.id), additional_claims={"role": user.role}
    )
    login_email_sent, login_email_status = _send_login_notification_email(
        user, method="Email & Password"
    )
    return jsonify(
        {
            "message": "Login successful",
            "access_token": access_token,
            "user": _serialize_user_with_profile(user),
            "login_email_sent": login_email_sent,
            "login_email_status": login_email_status,
        }
    ), 200


@auth_bp.post("/google")
@rate_limit(max_requests=25, window_seconds=60, key_prefix="google_auth")
def google_login():
    client_id = _get_google_client_id()
    if not client_id:
        return jsonify(
            {
                "error": (
                    "Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID in Vercel "
                    "Settings -> Environment Variables, then redeploy."
                ),
                "code": "GOOGLE_NOT_CONFIGURED",
            }
        ), 503

    payload = request.get_json(silent=True) or {}
    credential = (payload.get("credential") or "").strip()
    if not credential:
        return jsonify({"error": "Google credential token is required"}), 400

    try:
        claims = _verify_google_id_token(credential, client_id)
    except Exception:
        return jsonify({"error": "Invalid or expired Google sign-in token"}), 401

    if not claims.get("email_verified"):
        return jsonify({"error": "Google account email must be verified"}), 403

    email, email_err = normalize_email(claims.get("email"))
    if email_err or not email:
        return jsonify({"error": "Google account did not provide a valid email"}), 400

    full_name = (claims.get("name") or email.split("@")[0]).strip()[:150]
    picture_url = (claims.get("picture") or "").strip()[:500] or None

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    is_new_user = False

    try:
        user = User.query.filter_by(email=email).first()
        if user:
            if not user.is_active:
                return jsonify(
                    {"error": "Account has been deactivated. Contact an administrator."}
                ), 403
            user.last_login_at = now
            user.login_count = (user.login_count or 0) + 1
            if user.student_profile and not user.student_profile.profile_picture_url and picture_url:
                user.student_profile.profile_picture_url = picture_url
            db.session.add(
                LoginHistory(user_id=user.id, logged_in_at=now, ip_address=get_client_ip())
            )
            log_audit(
                actor_id=user.id,
                action="google_login",
                target_type="user",
                target_id=user.id,
                ip_address=get_client_ip(),
            )
            db.session.commit()
        else:
            is_new_user = True
            user = User(
                email=email,
                full_name=full_name,
                role="student",
                is_active=True,
                last_login_at=now,
                login_count=1,
            )
            user.set_password(secrets.token_urlsafe(32))
            db.session.add(user)
            db.session.flush()

            profile = StudentProfile(
                user_id=user.id,
                profile_picture_url=picture_url,
            )
            db.session.add(profile)
            db.session.add(
                LoginHistory(user_id=user.id, logged_in_at=now, ip_address=get_client_ip())
            )
            create_notification(
                user_id=user.id,
                title="Welcome to Club Connect!",
                message="You signed up with Google. Complete your profile and skills to get personalized club matches.",
                notif_type="welcome",
                related_entity_type="user",
                related_entity_id=user.id,
            )
            log_audit(
                actor_id=user.id,
                action="student_registered_google",
                target_type="user",
                target_id=user.id,
                ip_address=get_client_ip(),
            )
            db.session.commit()
    except SQLAlchemyError as exc:
        db.session.rollback()
        return db_error_response(exc)
    except Exception:
        db.session.rollback()
        return jsonify({"error": "Google sign-in failed due to a server error"}), 500

    access_token = create_access_token(
        identity=str(user.id), additional_claims={"role": user.role}
    )
    if is_new_user:
        email_sent, email_status = _send_welcome_email(user)
        return jsonify(
            {
                "message": "Account created with Google",
                "access_token": access_token,
                "user": _serialize_user_with_profile(user),
                "is_new_user": True,
                "welcome_email_sent": email_sent,
                "welcome_email_status": email_status,
            }
        ), 201

    email_sent, email_status = _send_login_notification_email(user, method="Google Sign-In")
    return jsonify(
        {
            "message": "Signed in with Google",
            "access_token": access_token,
            "user": _serialize_user_with_profile(user),
            "is_new_user": False,
            "login_email_sent": email_sent,
            "login_email_status": email_status,
        }
    ), 200


@auth_bp.post("/logout")
@jwt_required()
def logout():
    jwt_data = get_jwt()
    jti = jwt_data.get("jti")
    if jti and not RevokedToken.query.filter_by(jti=jti).first():
        db.session.add(RevokedToken(jti=jti))
        db.session.commit()
    return jsonify({"message": "Logged out successfully"}), 200


@auth_bp.get("/me")
@roles_required()
def me():
    user = get_current_user()
    return jsonify({"user": _serialize_user_with_profile(user)}), 200


@auth_bp.post("/forgot-password")
@rate_limit(max_requests=10, window_seconds=60, key_prefix="forgot")
def forgot_password():
    payload = request.get_json(silent=True) or {}
    email, email_err = normalize_email(payload.get("email"))
    if email_err:
        return jsonify({"error": "Valid email is required"}), 400

    user = User.query.filter_by(email=email).first()
    response_body = {
        "message": "If an account exists for that email, a password reset token has been generated."
    }
    if user:
        raw_token = secrets.token_urlsafe(32)
        user.reset_token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        user.reset_token_expires_at = (
            datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(minutes=30)
        )
        db.session.commit()
        if current_app.config.get("ENV") == "development" or current_app.debug or current_app.testing:
            response_body["dev_reset_token"] = raw_token

    return jsonify(response_body), 200


@auth_bp.post("/reset-password")
@rate_limit(max_requests=10, window_seconds=60, key_prefix="reset")
def reset_password():
    payload = request.get_json(silent=True) or {}
    token = (payload.get("token") or "").strip()
    new_password = payload.get("new_password") or ""

    if not token or len(new_password) < 8:
        return jsonify({"error": "Valid reset token and password (min 8 chars) required"}), 400

    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    user = User.query.filter_by(reset_token_hash=token_hash).first()
    if not user or not user.reset_token_expires_at or user.reset_token_expires_at < now:
        return jsonify({"error": "Invalid or expired reset token"}), 400

    user.set_password(new_password)
    user.reset_token_hash = None
    user.reset_token_expires_at = None
    db.session.commit()
    return jsonify({"message": "Password updated successfully. You can now log in."}), 200


@auth_bp.put("/change-password")
@roles_required()
def change_password():
    user = get_current_user()
    payload = request.get_json(silent=True) or {}
    current_pw = payload.get("current_password") or ""
    new_pw = payload.get("new_password") or ""
    if not user.check_password(current_pw):
        return jsonify({"error": "Current password is incorrect"}), 400
    if len(new_pw) < 8:
        return jsonify({"error": "New password must be at least 8 characters"}), 400
    user.set_password(new_pw)
    db.session.commit()
    return jsonify({"message": "Password changed successfully"}), 200
