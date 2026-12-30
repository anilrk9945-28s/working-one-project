import os
import re
import smtplib
from email.message import EmailMessage
from email.utils import parseaddr
from dotenv import dotenv_values
from flask import current_app
from config import BASE_DIR, parse_bool
from app.utils.validators import normalize_email

SPORTS_COORDINATOR_EMAIL = "basavanth677@gmail.com"
CODING_COORDINATOR_EMAIL = "anilrk9945@gmail.com"

_PLACEHOLDER_MARKERS = {
    "your-smtp-sender@gmail.com",
    "your-smtp-app-password",
    "your-16-char-app-password",
    "replace-with",
}

_SPORTS_KEYWORDS = {
    "sports",
    "sport",
    "athletics",
    "cricket",
    "football",
    "soccer",
    "basketball",
    "badminton",
    "volleyball",
    "tennis",
    "track",
    "fitness",
    "marathon",
    "swimming",
    "kabaddi",
    "chess",
    "table tennis",
    "tournament",
}

_CODING_KEYWORDS = {
    "coding",
    "code",
    "programming",
    "software",
    "software development",
    "web development",
    "web dev",
    "ai/ml",
    "ai",
    "ml",
    "machine learning",
    "deep learning",
    "data science",
    "data analytics",
    "hackathon",
    "hackathons",
    "technical coding",
    "coding competition",
    "coding competitions",
    "ai/ml competitions",
    "full-stack",
    "full stack",
    "open source",
    "algorithms",
    "cloud",
}


def _is_placeholder(value: str | None) -> bool:
    low = (value or "").strip().lower()
    return any(marker in low for marker in _PLACEHOLDER_MARKERS)


def _local_env_overrides() -> dict[str, str]:
    """Read fresh backend/.env values in non-testing local runs so saved .env edits take effect immediately."""
    if current_app.config.get("TESTING") or "PYTEST_CURRENT_TEST" in os.environ:
        return {}
    env_path = os.path.join(BASE_DIR, ".env")
    if not os.path.isfile(env_path):
        return {}
    raw = dotenv_values(env_path)
    return {k: (v or "").strip() for k, v in raw.items() if k}


def is_mail_test_mode() -> bool:
    """Safely check MAIL_TEST_MODE so string 'false' is never treated as True."""
    cfg = current_app.config
    local = _local_env_overrides()
    if "MAIL_TEST_MODE" in local:
        return parse_bool(local.get("MAIL_TEST_MODE"), default=False)
    if "MAIL_TEST_MODE" in cfg:
        return parse_bool(cfg.get("MAIL_TEST_MODE"), default=False)
    return parse_bool(os.getenv("MAIL_TEST_MODE"), default=False)


def _resolve_smtp_settings() -> dict:
    cfg = current_app.config
    local = _local_env_overrides()

    def _pick(key: str, default: str = "") -> str:
        if key in local and local[key] != "":
            return local[key]
        if key in cfg:
            return str(cfg.get(key) or "")
        return str(os.getenv(key) or default)

    server_host = _pick("MAIL_SERVER", "").strip()
    username = _pick("MAIL_USERNAME", "").strip()
    raw_password = _pick("MAIL_PASSWORD", "")
    # Gmail App Passwords are often copied with spaces; strip spaces when host is Gmail or if needed
    password = raw_password.replace(" ", "").strip() if "gmail" in server_host.lower() else raw_password.strip()
    port_raw = _pick("MAIL_PORT", "587") or "587"
    port = int(port_raw)
    use_ssl = parse_bool(
        local.get("MAIL_USE_SSL")
        if "MAIL_USE_SSL" in local
        else (cfg.get("MAIL_USE_SSL") if "MAIL_USE_SSL" in cfg else os.getenv("MAIL_USE_SSL")),
        default=(port == 465),
    )
    use_tls = parse_bool(
        local.get("MAIL_USE_TLS")
        if "MAIL_USE_TLS" in local
        else (cfg.get("MAIL_USE_TLS") if "MAIL_USE_TLS" in cfg else os.getenv("MAIL_USE_TLS")),
        default=(not use_ssl and port != 465),
    )
    raw_sender = (
        _pick("MAIL_FROM", "")
        or _pick("MAIL_DEFAULT_SENDER", "")
        or username
        or ""
    ).strip()
    return {
        "server": server_host,
        "port": port,
        "username": username,
        "password": password,
        "use_tls": use_tls,
        "use_ssl": use_ssl,
        "sender": raw_sender,
    }


def is_smtp_configured() -> bool:
    settings = _resolve_smtp_settings()
    if not (settings["server"] and settings["username"] and settings["password"]):
        return False
    if _is_placeholder(settings["username"]) or _is_placeholder(settings["password"]):
        return False
    return True


def get_delivery_mode() -> str:
    if current_app.config.get("TESTING"):
        return "testing"
    if is_mail_test_mode():
        return "test_mode"
    if is_smtp_configured():
        return "live_smtp"
    return "not_configured"


def verify_smtp_connection() -> tuple[bool, str]:
    """Verify live SMTP TCP connection and authentication without leaking secrets."""
    if is_mail_test_mode():
        return False, "MAIL_TEST_MODE is enabled (true). Set MAIL_TEST_MODE=false to use live SMTP."
    settings = _resolve_smtp_settings()
    if not is_smtp_configured():
        return False, "SMTP credentials are not configured on the server."

    try:
        if settings["use_ssl"]:
            with smtplib.SMTP_SSL(settings["server"], settings["port"], timeout=10) as smtp:
                smtp.ehlo()
                smtp.login(settings["username"], settings["password"])
                smtp.noop()
        else:
            with smtplib.SMTP(settings["server"], settings["port"], timeout=10) as smtp:
                smtp.ehlo()
                if settings["use_tls"]:
                    smtp.starttls()
                    smtp.ehlo()
                smtp.login(settings["username"], settings["password"])
                smtp.noop()
        return True, f"SMTP connection and authentication verified on {settings['server']}:{settings['port']}"
    except smtplib.SMTPAuthenticationError:
        current_app.logger.warning(
            "SMTP verification failed authentication for user=%s server=%s:%s",
            settings["username"],
            settings["server"],
            settings["port"],
        )
        return False, "SMTP authentication failed. Check MAIL_USERNAME and MAIL_PASSWORD (use a valid 16-character Gmail App Password)."
    except smtplib.SMTPServerDisconnected:
        current_app.logger.warning(
            "SMTP server disconnected during login for user=%s server=%s:%s",
            settings["username"],
            settings["server"],
            settings["port"],
        )
        return (
            False,
            f"Google/SMTP server rejected login for {settings['username']} (535 BadCredentials / connection closed). Generate a fresh 16-character App Password inside {settings['username']}'s Google Account and paste it into backend/.env MAIL_PASSWORD.",
        )
    except Exception as exc:
        current_app.logger.warning(
            "SMTP verification failed on %s:%s (%s)",
            settings["server"],
            settings["port"],
            type(exc).__name__,
        )
        return False, f"SMTP connection failed: {type(exc).__name__}"


def _extract_email_address(raw_addr: str | None) -> str:
    _, addr = parseaddr(raw_addr or "")
    return (addr or raw_addr or "").strip()


def validate_recipient_email(raw_email: str | None) -> tuple[str | None, str | None]:
    if not raw_email or not str(raw_email).strip():
        return None, "No recipient email address configured"
    cleaned = _extract_email_address(str(raw_email))
    norm, err = normalize_email(cleaned)
    if err or not norm:
        return None, f"Invalid recipient email address: {err or cleaned}"
    return norm, None


def _matches_domain_keywords(text: str, keywords: set[str]) -> bool:
    low = (text or "").lower()
    for kw in keywords:
        if " " in kw or "/" in kw or "-" in kw:
            if kw in low:
                return True
        else:
            if re.search(rf"\b{re.escape(kw)}\b", low):
                return True
    return False


_EXPLICIT_SPORTS_CATEGORIES = {
    "sports",
    "sport",
    "cricket",
    "football",
    "soccer",
    "basketball",
    "badminton",
    "athletics",
    "volleyball",
    "sports events",
    "sports event",
    "sports competitions",
    "sports competition",
    "sports and fitness",
    "fitness",
}

_EXPLICIT_CODING_CATEGORIES = {
    "coding",
    "programming",
    "software development",
    "software engineering",
    "web development",
    "web dev",
    "ai/ml",
    "ai",
    "ml",
    "artificial intelligence",
    "machine learning",
    "deep learning",
    "data science",
    "data analytics",
    "hackathons",
    "hackathon",
    "coding competitions",
    "coding competition",
    "ai/ml competitions",
    "technical competitions",
    "technical competition",
    "technical coding competitions",
    "technical events",
    "technical",
}


def classify_opportunity_routing_group(
    category: str | None,
    title: str | None = "",
    skills: list[str] | None = None,
) -> str:
    """Return 'sports', 'coding', or 'other' using normalized category-first matching."""
    cat_norm = " ".join((category or "").strip().lower().split())

    if cat_norm in _EXPLICIT_SPORTS_CATEGORIES or _matches_domain_keywords(cat_norm, _SPORTS_KEYWORDS):
        return "sports"

    if cat_norm in _EXPLICIT_CODING_CATEGORIES or _matches_domain_keywords(cat_norm, _CODING_KEYWORDS):
        return "coding"

    # Only fall back to title/skills when category is absent or generic
    if cat_norm in {"", "general", "other", "career development", "career development programmes"}:
        combined = " ".join([title or "", " ".join(str(s) for s in (skills or []))])
        if _matches_domain_keywords(combined, _SPORTS_KEYWORDS):
            return "sports"
        if _matches_domain_keywords(combined, _CODING_KEYWORDS):
            return "coding"

    return "other"


def resolve_coordinator_email(
    category: str | None,
    title: str | None = "",
    skills: list[str] | None = None,
    club=None,
    opportunity=None,
) -> tuple[str | None, str, str]:
    """
    Resolve coordinator email for an opportunity or club.
    Returns (email_or_none, routing_group, explanation).
    """
    group = classify_opportunity_routing_group(category=category, title=title, skills=skills)

    if group == "sports":
        return (
            SPORTS_COORDINATOR_EMAIL,
            "sports",
            f"Routed to Sports Coordinator ({SPORTS_COORDINATOR_EMAIL})",
        )
    if group == "coding":
        return (
            CODING_COORDINATOR_EMAIL,
            "coding",
            f"Routed to Coding & Tech Coordinator ({CODING_COORDINATOR_EMAIL})",
        )

    # Other categories: use database coordinator mappings first
    if club is not None:
        if getattr(club, "leader_email", None):
            return (
                club.leader_email,
                "club_database",
                f"Routed to club coordinator ({club.leader_email})",
            )
        if getattr(club, "club_head", None) and getattr(club.club_head, "user", None):
            return (
                club.club_head.user.email,
                "club_database",
                f"Routed to club head ({club.club_head.user.email})",
            )

    if opportunity is not None and getattr(opportunity, "coordinator_email", None):
        return (
            opportunity.coordinator_email,
            "opportunity_database",
            f"Routed to opportunity coordinator ({opportunity.coordinator_email})",
        )

    # Check if a matching approved club in the DB for this category has a coordinator email
    if category:
        from app.models import Club

        matching_club = (
            Club.query.filter(
                Club.approval_status == "Approved",
                Club.category.ilike(category.strip()),
            )
            .order_by(Club.id.asc())
            .all()
        )
        for c in matching_club:
            if c.leader_email:
                return (
                    c.leader_email,
                    "category_database",
                    f"Routed to {c.category} coordinator ({c.leader_email})",
                )
            if c.club_head and c.club_head.user and c.club_head.user.email:
                return (
                    c.club_head.user.email,
                    "category_database",
                    f"Routed to {c.category} club head ({c.club_head.user.email})",
                )

    raw_default = (
        current_app.config.get("DEFAULT_COORDINATOR_EMAIL")
        or os.getenv("DEFAULT_COORDINATOR_EMAIL")
        or ""
    ).strip()
    if raw_default and not _is_placeholder(raw_default):
        norm_default, default_err = validate_recipient_email(raw_default)
        if not default_err and norm_default:
            return (
                norm_default,
                "default_coordinator",
                f"Routed to Default Coordinator ({norm_default})",
            )

    return (
        None,
        "unconfigured",
        f"No coordinator email is configured in the database for category '{category or 'General'}'. Assign a coordinator email to this opportunity or matching club.",
    )


def send_email(
    to_email: str | None,
    subject: str,
    body_text: str,
    body_html: str | None = None,
    reply_to: str | None = None,
) -> tuple[bool, str]:
    """Send an email via configured SMTP server (or record in safe test mode)."""
    valid_to, validation_err = validate_recipient_email(to_email)
    if validation_err or not valid_to:
        return False, validation_err or "Invalid recipient email address"

    cfg = current_app.config
    if cfg.get("TESTING"):
        cfg.setdefault("SENT_TEST_EMAILS", []).append(
            {
                "to": valid_to,
                "subject": subject,
                "body_text": body_text,
                "reply_to": reply_to,
                "mode": "testing",
            }
        )
        return True, f"Recorded in test outbox for {valid_to}"

    if is_mail_test_mode():
        cfg.setdefault("SENT_TEST_EMAILS", []).append(
            {
                "to": valid_to,
                "subject": subject,
                "body_text": body_text,
                "reply_to": reply_to,
                "mode": "safe_test_mode",
            }
        )
        return (
            False,
            f"Safe test mode is active (MAIL_TEST_MODE=true). Email to {valid_to} was logged locally and NOT sent via live SMTP.",
        )

    settings = _resolve_smtp_settings()
    server_host = settings["server"]
    username = settings["username"]
    password = settings["password"]
    port = settings["port"]
    use_tls = settings["use_tls"]
    use_ssl = settings["use_ssl"]
    raw_sender = settings["sender"]

    if not server_host or not username or not password:
        return (
            False,
            "SMTP credentials are not configured on the server. Set MAIL_SERVER, MAIL_PORT, MAIL_USERNAME, MAIL_PASSWORD, and MAIL_FROM.",
        )

    if _is_placeholder(username) or _is_placeholder(password):
        return (
            False,
            "SMTP credentials are still set to placeholder values. Replace MAIL_USERNAME and MAIL_PASSWORD with real SMTP credentials.",
        )

    sender_addr = _extract_email_address(raw_sender)
    if not sender_addr:
        return False, "MAIL_FROM sender email address is invalid or missing."

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = raw_sender
    msg["To"] = valid_to
    if reply_to:
        valid_reply, _ = validate_recipient_email(reply_to)
        if valid_reply:
            msg["Reply-To"] = valid_reply
    msg.set_content(body_text)
    if body_html:
        msg.add_alternative(body_html, subtype="html")

    try:
        if use_ssl:
            with smtplib.SMTP_SSL(server_host, port, timeout=12) as smtp:
                smtp.ehlo()
                smtp.login(username, password)
                refused = smtp.send_message(msg)
        else:
            with smtplib.SMTP(server_host, port, timeout=12) as smtp:
                smtp.ehlo()
                if use_tls:
                    smtp.starttls()
                    smtp.ehlo()
                smtp.login(username, password)
                refused = smtp.send_message(msg)

        if refused and valid_to in refused:
            current_app.logger.warning(
                "SMTP server refused recipient=%s on server=%s:%s",
                valid_to,
                server_host,
                port,
            )
            return False, f"SMTP server refused recipient {valid_to}"

        current_app.logger.info(
            "Email sent via SMTP server=%s:%s to=%s subject=%s",
            server_host,
            port,
            valid_to,
            subject[:80],
        )
        return True, f"Email accepted by SMTP server for {valid_to}"
    except smtplib.SMTPAuthenticationError:
        current_app.logger.warning(
            "SMTP authentication failed for user=%s server=%s:%s",
            username,
            server_host,
            port,
        )
        return (
            False,
            "SMTP authentication failed. Verify MAIL_USERNAME and MAIL_PASSWORD (use a valid 16-character App Password for Gmail).",
        )
    except smtplib.SMTPServerDisconnected:
        current_app.logger.warning(
            "SMTP server disconnected during delivery for user=%s server=%s:%s",
            username,
            server_host,
            port,
        )
        return (
            False,
            f"Google/SMTP server rejected login for {username} (BadCredentials / connection closed). Generate a fresh 16-character App Password while signed into {username} and paste it into backend/.env MAIL_PASSWORD.",
        )
    except smtplib.SMTPException as exc:
        current_app.logger.warning(
            "SMTP error sending to=%s server=%s:%s err=%s",
            valid_to,
            server_host,
            port,
            type(exc).__name__,
        )
        return False, f"SMTP delivery failed: {type(exc).__name__}"
    except Exception as exc:
        current_app.logger.warning(
            "Unexpected error sending email to=%s server=%s:%s err=%s",
            valid_to,
            server_host,
            port,
            type(exc).__name__,
        )
        return False, f"SMTP delivery failed: {type(exc).__name__}"


def send_and_log_opportunity_email(
    *,
    opp_app_id: int | None,
    to_email: str,
    recipient_role: str,
    category: str | None,
    routing_group: str | None,
    subject: str,
    body_text: str,
    reply_to: str | None = None,
) -> tuple[bool, str]:
    """Send an email and persist an EmailNotificationLog entry for tracking and safe retries."""
    from datetime import datetime, timezone
    from app.extensions import db
    from app.models import EmailNotificationLog

    sent, status_msg = send_email(to_email, subject, body_text, reply_to=reply_to)
    if sent:
        log_status = "sent"
        err_msg = None
    elif is_mail_test_mode():
        log_status = "test_mode"
        err_msg = status_msg[:300]
    else:
        log_status = "failed"
        err_msg = status_msg[:300]

    db.session.add(
        EmailNotificationLog(
            opportunity_application_id=opp_app_id,
            recipient_email=to_email,
            recipient_role=recipient_role,
            category=category,
            routing_group=routing_group,
            subject=subject[:255],
            body_text=body_text,
            reply_to=reply_to,
            status=log_status,
            error_message=err_msg,
            retry_count=0,
            last_attempt_at=datetime.now(timezone.utc).replace(tzinfo=None),
        )
    )
    return sent, status_msg
