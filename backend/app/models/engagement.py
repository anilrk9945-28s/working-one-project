from app.extensions import db
from app.models.base import utcnow


class Notification(db.Model):
    __tablename__ = "notifications"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title = db.Column(db.String(180), nullable=False)
    message = db.Column(db.Text, nullable=False)
    type = db.Column(db.String(60), nullable=False, default="info", index=True)
    related_entity_type = db.Column(db.String(60), nullable=True)
    related_entity_id = db.Column(db.Integer, nullable=True)
    is_read = db.Column(db.Boolean, nullable=False, default=False, index=True)
    read_at = db.Column(db.DateTime, nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    user = db.relationship("User", back_populates="notifications")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "title": self.title,
            "message": self.message,
            "type": self.type,
            "related_entity_type": self.related_entity_type,
            "related_entity_id": self.related_entity_id,
            "is_read": self.is_read,
            "read_at": self.read_at.isoformat() if self.read_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class RecommendationResult(db.Model):
    __tablename__ = "recommendation_results"

    id = db.Column(db.Integer, primary_key=True)
    student_profile_id = db.Column(
        db.Integer,
        db.ForeignKey("student_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    club_id = db.Column(
        db.Integer, db.ForeignKey("clubs.id", ondelete="CASCADE"), nullable=False, index=True
    )
    total_score = db.Column(db.Float, nullable=False)
    skill_score = db.Column(db.Float, nullable=False, default=0.0)
    interest_score = db.Column(db.Float, nullable=False, default=0.0)
    experience_score = db.Column(db.Float, nullable=False, default=0.0)
    participation_score = db.Column(db.Float, nullable=False, default=0.0)
    availability_score = db.Column(db.Float, nullable=False, default=0.0)
    matching_skills = db.Column(db.JSON, nullable=False, default=list)
    missing_skills = db.Column(db.JSON, nullable=False, default=list)
    matching_interests = db.Column(db.JSON, nullable=False, default=list)
    is_eligible = db.Column(db.Boolean, nullable=False, default=True)
    eligibility_reason = db.Column(db.String(255), nullable=False, default="Eligible")
    explanation = db.Column(db.Text, nullable=False)
    computed_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    student_profile = db.relationship("StudentProfile")
    club = db.relationship("Club")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "student_profile_id": self.student_profile_id,
            "club_id": self.club_id,
            "total_score": self.total_score,
            "skill_score": self.skill_score,
            "interest_score": self.interest_score,
            "experience_score": self.experience_score,
            "participation_score": self.participation_score,
            "availability_score": self.availability_score,
            "matching_skills": self.matching_skills or [],
            "missing_skills": self.missing_skills or [],
            "matching_interests": self.matching_interests or [],
            "is_eligible": self.is_eligible,
            "eligibility_reason": self.eligibility_reason,
            "explanation": self.explanation,
            "computed_at": self.computed_at.isoformat() if self.computed_at else None,
        }


class RecommendationFeedback(db.Model):
    __tablename__ = "recommendation_feedback"

    id = db.Column(db.Integer, primary_key=True)
    student_profile_id = db.Column(
        db.Integer,
        db.ForeignKey("student_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    club_id = db.Column(
        db.Integer, db.ForeignKey("clubs.id", ondelete="CASCADE"), nullable=False, index=True
    )
    recommendation_result_id = db.Column(
        db.Integer,
        db.ForeignKey("recommendation_results.id", ondelete="SET NULL"),
        nullable=True,
    )
    rating = db.Column(db.Integer, nullable=False)
    is_helpful = db.Column(db.Boolean, nullable=False, default=True)
    comment = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    student_profile = db.relationship("StudentProfile")
    club = db.relationship("Club")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "student_profile_id": self.student_profile_id,
            "club_id": self.club_id,
            "recommendation_result_id": self.recommendation_result_id,
            "rating": self.rating,
            "is_helpful": self.is_helpful,
            "comment": self.comment,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class Report(db.Model):
    __tablename__ = "reports"

    id = db.Column(db.Integer, primary_key=True)
    reporter_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    report_type = db.Column(db.String(60), nullable=False, index=True)
    target_type = db.Column(db.String(60), nullable=True)
    target_id = db.Column(db.Integer, nullable=True)
    subject = db.Column(db.String(200), nullable=False)
    description = db.Column(db.Text, nullable=False)
    status = db.Column(db.String(32), nullable=False, default="Open", index=True)
    resolution_notes = db.Column(db.Text, nullable=True)
    resolved_by = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    resolved_at = db.Column(db.DateTime, nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    reporter = db.relationship("User", foreign_keys=[reporter_id])
    resolver = db.relationship("User", foreign_keys=[resolved_by])

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "reporter_id": self.reporter_id,
            "reporter_name": self.reporter.full_name if self.reporter else None,
            "reporter_role": self.reporter.role if self.reporter else None,
            "report_type": self.report_type,
            "target_type": self.target_type,
            "target_id": self.target_id,
            "subject": self.subject,
            "description": self.description,
            "status": self.status,
            "resolution_notes": self.resolution_notes,
            "resolved_by": self.resolved_by,
            "resolved_at": self.resolved_at.isoformat() if self.resolved_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class AuditLog(db.Model):
    __tablename__ = "audit_logs"

    id = db.Column(db.Integer, primary_key=True)
    actor_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    action = db.Column(db.String(100), nullable=False, index=True)
    target_type = db.Column(db.String(60), nullable=True)
    target_id = db.Column(db.Integer, nullable=True)
    details = db.Column(db.JSON, nullable=False, default=dict)
    ip_address = db.Column(db.String(64), nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    actor = db.relationship("User")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "actor_id": self.actor_id,
            "actor_email": self.actor.email if self.actor else None,
            "action": self.action,
            "target_type": self.target_type,
            "target_id": self.target_id,
            "details": self.details or {},
            "ip_address": self.ip_address,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class RecommendationHistory(db.Model):
    __tablename__ = "recommendation_history"

    id = db.Column(db.Integer, primary_key=True)
    student_profile_id = db.Column(
        db.Integer,
        db.ForeignKey("student_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    profile_snapshot = db.Column(db.JSON, nullable=False, default=dict)
    top_recommendations = db.Column(db.JSON, nullable=False, default=list)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow, index=True)

    student_profile = db.relationship("StudentProfile")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "student_profile_id": self.student_profile_id,
            "profile_snapshot": self.profile_snapshot or {},
            "top_recommendations": self.top_recommendations or [],
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class StudentConnection(db.Model):
    __tablename__ = "student_connections"
    __table_args__ = (
        db.UniqueConstraint(
            "requester_profile_id", "target_profile_id", name="uq_student_connection_pair"
        ),
    )

    id = db.Column(db.Integer, primary_key=True)
    requester_profile_id = db.Column(
        db.Integer,
        db.ForeignKey("student_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    target_profile_id = db.Column(
        db.Integer,
        db.ForeignKey("student_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    status = db.Column(db.String(32), nullable=False, default="Pending", index=True)
    message = db.Column(db.String(300), nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    requester = db.relationship("StudentProfile", foreign_keys=[requester_profile_id])
    target = db.relationship("StudentProfile", foreign_keys=[target_profile_id])

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "requester_profile_id": self.requester_profile_id,
            "requester_name": (
                self.requester.user.full_name
                if self.requester and self.requester.user
                else None
            ),
            "requester_department": self.requester.department if self.requester else None,
            "target_profile_id": self.target_profile_id,
            "target_name": (
                self.target.user.full_name if self.target and self.target.user else None
            ),
            "target_department": self.target.department if self.target else None,
            "status": self.status,
            "message": self.message,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class StudentAchievement(db.Model):
    __tablename__ = "student_achievements"
    __table_args__ = (
        db.UniqueConstraint(
            "student_profile_id", "badge_key", name="uq_student_achievement_badge"
        ),
    )

    id = db.Column(db.Integer, primary_key=True)
    student_profile_id = db.Column(
        db.Integer,
        db.ForeignKey("student_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    badge_key = db.Column(db.String(60), nullable=False, index=True)
    title = db.Column(db.String(120), nullable=False)
    description = db.Column(db.String(255), nullable=False)
    verification_source = db.Column(db.String(180), nullable=False)
    earned_at = db.Column(db.DateTime, nullable=False, default=utcnow)

    student_profile = db.relationship("StudentProfile")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "student_profile_id": self.student_profile_id,
            "badge_key": self.badge_key,
            "title": self.title,
            "description": self.description,
            "verification_source": self.verification_source,
            "earned_at": self.earned_at.isoformat() if self.earned_at else None,
        }


class EmailNotificationLog(db.Model):
    __tablename__ = "email_notification_logs"

    id = db.Column(db.Integer, primary_key=True)
    opportunity_application_id = db.Column(
        db.Integer,
        db.ForeignKey("opportunity_applications.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    recipient_email = db.Column(db.String(191), nullable=False, index=True)
    recipient_role = db.Column(db.String(32), nullable=False, default="coordinator")
    category = db.Column(db.String(80), nullable=True)
    routing_group = db.Column(db.String(40), nullable=True)
    subject = db.Column(db.String(255), nullable=False)
    body_text = db.Column(db.Text, nullable=False)
    reply_to = db.Column(db.String(191), nullable=True)
    status = db.Column(db.String(32), nullable=False, default="pending", index=True)
    error_message = db.Column(db.String(300), nullable=True)
    retry_count = db.Column(db.Integer, nullable=False, default=0)
    last_attempt_at = db.Column(db.DateTime, nullable=False, default=utcnow, index=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "opportunity_application_id": self.opportunity_application_id,
            "recipient_email": self.recipient_email,
            "recipient_role": self.recipient_role,
            "category": self.category,
            "routing_group": self.routing_group,
            "subject": self.subject,
            "status": self.status,
            "error_message": self.error_message,
            "retry_count": self.retry_count,
            "last_attempt_at": self.last_attempt_at.isoformat() if self.last_attempt_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
