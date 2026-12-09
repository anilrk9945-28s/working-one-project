from datetime import date
from app.extensions import db
from app.models.base import utcnow

OPPORTUNITY_APPLICATION_STATUSES = (
    "Applied",
    "Under Review",
    "Accepted",
    "Rejected",
)


class Opportunity(db.Model):
    __tablename__ = "opportunities"

    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(200), nullable=False, index=True)
    description = db.Column(db.Text, nullable=False)
    organizer = db.Column(db.String(150), nullable=False)
    category = db.Column(db.String(80), nullable=False, index=True)
    coordinator_email = db.Column(db.String(191), nullable=True, index=True)
    registration_link = db.Column(db.String(500), nullable=True)
    start_date = db.Column(db.Date, nullable=False)
    end_date = db.Column(db.Date, nullable=False)
    registration_deadline = db.Column(db.Date, nullable=False, index=True)
    eligibility = db.Column(db.String(255), nullable=False, default="All college students")
    required_skills = db.Column(db.JSON, nullable=False, default=list)
    mode = db.Column(db.String(30), nullable=False, default="Online", index=True)
    location = db.Column(db.String(180), nullable=True)
    is_approved = db.Column(db.Boolean, nullable=False, default=True, index=True)
    created_by = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    creator = db.relationship("User")
    saved_by = db.relationship(
        "SavedOpportunity", back_populates="opportunity", cascade="all, delete-orphan"
    )
    applications = db.relationship(
        "OpportunityApplication", back_populates="opportunity", cascade="all, delete-orphan"
    )

    @property
    def is_expired(self) -> bool:
        return bool(self.registration_deadline and self.registration_deadline < date.today())

    def to_dict(
        self,
        is_saved: bool = False,
        application_status: str | None = None,
        has_applied: bool = False,
    ) -> dict:
        return {
            "id": self.id,
            "title": self.title,
            "description": self.description,
            "organizer": self.organizer,
            "category": self.category,
            "coordinator_email": self.coordinator_email,
            "registration_link": self.registration_link,
            "start_date": self.start_date.isoformat() if self.start_date else None,
            "end_date": self.end_date.isoformat() if self.end_date else None,
            "registration_deadline": (
                self.registration_deadline.isoformat() if self.registration_deadline else None
            ),
            "eligibility": self.eligibility,
            "required_skills": self.required_skills or [],
            "mode": self.mode,
            "location": self.location,
            "is_approved": self.is_approved,
            "is_expired": self.is_expired,
            "is_saved": is_saved,
            "has_applied": has_applied,
            "application_status": application_status,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class SavedOpportunity(db.Model):
    __tablename__ = "saved_opportunities"
    __table_args__ = (
        db.UniqueConstraint(
            "student_profile_id", "opportunity_id", name="uq_student_saved_opportunity"
        ),
    )

    id = db.Column(db.Integer, primary_key=True)
    student_profile_id = db.Column(
        db.Integer,
        db.ForeignKey("student_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    opportunity_id = db.Column(
        db.Integer,
        db.ForeignKey("opportunities.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    student_profile = db.relationship("StudentProfile", back_populates="saved_opportunities")
    opportunity = db.relationship("Opportunity", back_populates="saved_by")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "student_profile_id": self.student_profile_id,
            "opportunity_id": self.opportunity_id,
            "opportunity": self.opportunity.to_dict(is_saved=True) if self.opportunity else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class OpportunityApplication(db.Model):
    __tablename__ = "opportunity_applications"
    __table_args__ = (
        db.UniqueConstraint(
            "student_profile_id", "opportunity_id", name="uq_student_opportunity_application"
        ),
    )

    id = db.Column(db.Integer, primary_key=True)
    student_profile_id = db.Column(
        db.Integer,
        db.ForeignKey("student_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    opportunity_id = db.Column(
        db.Integer,
        db.ForeignKey("opportunities.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    status = db.Column(db.String(32), nullable=False, default="Applied", index=True)
    notes = db.Column(db.Text, nullable=True)
    coordinator_email = db.Column(db.String(191), nullable=True)
    routing_group = db.Column(db.String(40), nullable=True)
    coordinator_email_sent = db.Column(db.Boolean, nullable=False, default=False)
    coordinator_email_status = db.Column(db.String(255), nullable=True)
    student_email_sent = db.Column(db.Boolean, nullable=False, default=False)
    student_email_status = db.Column(db.String(255), nullable=True)
    applied_at = db.Column(db.DateTime, nullable=False, default=utcnow, index=True)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    student_profile = db.relationship("StudentProfile", back_populates="opportunity_applications")
    opportunity = db.relationship("Opportunity", back_populates="applications")

    def to_dict(self, include_student: bool = False) -> dict:
        opp = self.opportunity
        data = {
            "id": self.id,
            "student_profile_id": self.student_profile_id,
            "opportunity_id": self.opportunity_id,
            "opportunity_title": opp.title if opp else None,
            "opportunity_category": opp.category if opp else None,
            "opportunity_organizer": opp.organizer if opp else None,
            "opportunity_mode": opp.mode if opp else None,
            "opportunity_location": opp.location if opp else None,
            "registration_deadline": (
                opp.registration_deadline.isoformat()
                if opp and opp.registration_deadline
                else None
            ),
            "status": self.status,
            "notes": self.notes,
            "coordinator_email": self.coordinator_email,
            "routing_group": self.routing_group,
            "coordinator_email_sent": self.coordinator_email_sent,
            "coordinator_email_status": self.coordinator_email_status,
            "student_email_sent": self.student_email_sent,
            "student_email_status": self.student_email_status,
            "applied_at": self.applied_at.isoformat() if self.applied_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
        if include_student and self.student_profile:
            data["student"] = {
                "id": self.student_profile.id,
                "full_name": self.student_profile.user.full_name if self.student_profile.user else None,
                "email": self.student_profile.user.email if self.student_profile.user else None,
                "department": self.student_profile.department,
                "academic_year": self.student_profile.academic_year,
                "skills": [
                    s.skill.name for s in (self.student_profile.skills or []) if s.skill is not None
                ],
            }
        return data
