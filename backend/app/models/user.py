from werkzeug.security import generate_password_hash, check_password_hash
from app.extensions import db
from app.models.base import utcnow


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(191), nullable=False, unique=True, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(32), nullable=False, default="student", index=True)
    full_name = db.Column(db.String(150), nullable=False)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    reset_token_hash = db.Column(db.String(255), nullable=True)
    reset_token_expires_at = db.Column(db.DateTime, nullable=True)
    last_login_at = db.Column(db.DateTime, nullable=True, index=True)
    login_count = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    student_profile = db.relationship(
        "StudentProfile", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    club_head_profile = db.relationship(
        "ClubHeadProfile", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    notifications = db.relationship(
        "Notification", back_populates="user", cascade="all, delete-orphan"
    )
    login_history = db.relationship(
        "LoginHistory", back_populates="user", cascade="all, delete-orphan"
    )

    def set_password(self, raw_password: str) -> None:
        self.password_hash = generate_password_hash(raw_password)

    def check_password(self, raw_password: str) -> bool:
        return check_password_hash(self.password_hash, raw_password)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "email": self.email,
            "role": self.role,
            "full_name": self.full_name,
            "is_active": self.is_active,
            "last_login_at": self.last_login_at.isoformat() if self.last_login_at else None,
            "login_count": self.login_count or 0,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class StudentProfile(db.Model):
    __tablename__ = "student_profiles"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    phone = db.Column(db.String(30), nullable=True)
    college = db.Column(db.String(180), nullable=True)
    department = db.Column(db.String(120), nullable=True, index=True)
    academic_year = db.Column(db.String(40), nullable=True, index=True)
    bio = db.Column(db.Text, nullable=True)
    profile_picture_url = db.Column(db.String(500), nullable=True)
    interests = db.Column(db.JSON, nullable=False, default=list)
    non_technical_skills = db.Column(db.JSON, nullable=False, default=list)
    hobbies = db.Column(db.JSON, nullable=False, default=list)
    career_goals = db.Column(db.Text, nullable=True)
    preferred_activities = db.Column(db.JSON, nullable=False, default=list)
    experience_level = db.Column(db.String(40), nullable=False, default="Beginner")
    privacy_settings = db.Column(db.JSON, nullable=False, default=dict)
    previous_experience = db.Column(db.Text, nullable=True)
    projects = db.Column(db.JSON, nullable=False, default=list)
    github_url = db.Column(db.String(300), nullable=True)
    portfolio_url = db.Column(db.String(300), nullable=True)
    preferred_categories = db.Column(db.JSON, nullable=False, default=list)
    weekly_availability_hours = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    user = db.relationship("User", back_populates="student_profile")
    skills = db.relationship(
        "StudentSkill", back_populates="student_profile", cascade="all, delete-orphan"
    )
    certificates = db.relationship(
        "Certificate", back_populates="student_profile", cascade="all, delete-orphan"
    )
    applications = db.relationship(
        "Application", back_populates="student_profile", cascade="all, delete-orphan"
    )
    saved_opportunities = db.relationship(
        "SavedOpportunity", back_populates="student_profile", cascade="all, delete-orphan"
    )
    opportunity_applications = db.relationship(
        "OpportunityApplication", back_populates="student_profile", cascade="all, delete-orphan"
    )
    availabilities = db.relationship(
        "Availability", back_populates="student_profile", cascade="all, delete-orphan"
    )

    def default_privacy(self) -> dict:
        base = {
            "show_email": False,
            "show_phone": False,
            "show_projects": True,
            "show_skills": True,
            "open_to_teams": True,
        }
        if isinstance(self.privacy_settings, dict):
            base.update(self.privacy_settings)
        return base

    def completion_percentage(self) -> int:
        checks = [
            bool(self.phone),
            bool(self.college),
            bool(self.department),
            bool(self.academic_year),
            bool(self.interests and len(self.interests) > 0),
            bool(self.skills and len(self.skills) > 0),
            bool(
                (self.projects and len(self.projects) > 0)
                or (self.previous_experience and self.previous_experience.strip())
            ),
            bool(self.github_url or self.portfolio_url),
            bool(self.weekly_availability_hours and self.weekly_availability_hours > 0),
            bool(self.preferred_categories and len(self.preferred_categories) > 0),
        ]
        return int(round((sum(1 for c in checks if c) / len(checks)) * 100))

    def to_dict(self, include_relations: bool = False) -> dict:
        data = {
            "id": self.id,
            "user_id": self.user_id,
            "full_name": self.user.full_name if self.user else None,
            "email": self.user.email if self.user else None,
            "phone": self.phone,
            "college": self.college,
            "department": self.department,
            "academic_year": self.academic_year,
            "bio": self.bio,
            "profile_picture_url": self.profile_picture_url,
            "interests": self.interests or [],
            "non_technical_skills": self.non_technical_skills or [],
            "hobbies": self.hobbies or [],
            "career_goals": self.career_goals,
            "preferred_activities": self.preferred_activities or [],
            "experience_level": self.experience_level or "Beginner",
            "privacy_settings": self.default_privacy(),
            "previous_experience": self.previous_experience,
            "projects": self.projects or [],
            "github_url": self.github_url,
            "portfolio_url": self.portfolio_url,
            "preferred_categories": self.preferred_categories or [],
            "weekly_availability_hours": self.weekly_availability_hours or 0,
            "completion_percentage": self.completion_percentage(),
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
        if include_relations:
            data["skills"] = [s.to_dict() for s in self.skills]
            data["certificates"] = [c.to_dict() for c in self.certificates]
            data["availability_slots"] = [a.to_dict() for a in self.availabilities]
        return data


class ClubHeadProfile(db.Model):
    __tablename__ = "club_head_profiles"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    phone = db.Column(db.String(30), nullable=True)
    department = db.Column(db.String(120), nullable=True)
    designation = db.Column(db.String(120), nullable=True)
    bio = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    user = db.relationship("User", back_populates="club_head_profile")
    clubs = db.relationship("Club", back_populates="club_head")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "full_name": self.user.full_name if self.user else None,
            "email": self.user.email if self.user else None,
            "phone": self.phone,
            "department": self.department,
            "designation": self.designation,
            "bio": self.bio,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class Availability(db.Model):
    __tablename__ = "availability"

    id = db.Column(db.Integer, primary_key=True)
    student_profile_id = db.Column(
        db.Integer,
        db.ForeignKey("student_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    day_of_week = db.Column(db.String(20), nullable=False)
    start_time = db.Column(db.String(20), nullable=False)
    end_time = db.Column(db.String(20), nullable=False)
    hours_per_week = db.Column(db.Integer, nullable=False, default=2)
    preferred_mode = db.Column(db.String(30), nullable=False, default="Hybrid")
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    student_profile = db.relationship("StudentProfile", back_populates="availabilities")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "student_profile_id": self.student_profile_id,
            "day_of_week": self.day_of_week,
            "start_time": self.start_time,
            "end_time": self.end_time,
            "hours_per_week": self.hours_per_week,
            "preferred_mode": self.preferred_mode,
        }


class RevokedToken(db.Model):
    __tablename__ = "revoked_tokens"

    id = db.Column(db.Integer, primary_key=True)
    jti = db.Column(db.String(120), nullable=False, unique=True, index=True)
    revoked_at = db.Column(db.DateTime, nullable=False, default=utcnow)


class LoginHistory(db.Model):
    __tablename__ = "login_history"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    logged_in_at = db.Column(db.DateTime, nullable=False, default=utcnow, index=True)
    ip_address = db.Column(db.String(64), nullable=True)

    user = db.relationship("User", back_populates="login_history")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "logged_in_at": self.logged_in_at.isoformat() if self.logged_in_at else None,
            "ip_address": self.ip_address,
        }
