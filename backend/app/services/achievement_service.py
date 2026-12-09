from app.extensions import db
from app.models import (
    Application,
    Certificate,
    OpportunityApplication,
    SkillGapProgress,
    StudentAchievement,
    StudentConnection,
    StudentProfile,
)

BADGE_DEFINITIONS = [
    {
        "badge_key": "first_club_joined",
        "title": "First Club Joined",
        "description": "Accepted into your first campus club role.",
        "requirement": "Have at least 1 club application marked Selected.",
        "icon": "Users",
    },
    {
        "badge_key": "first_event_attended",
        "title": "First Event Attended",
        "description": "Completed or accepted into your first external event or workshop.",
        "requirement": "Have an Accepted opportunity application or verified event certificate.",
        "icon": "CalendarCheck",
    },
    {
        "badge_key": "hackathon_participant",
        "title": "Hackathon Participant",
        "description": "Participated in a verified hackathon or coding competition.",
        "requirement": "Accepted in a Hackathon opportunity or verified hackathon certificate.",
        "icon": "Code2",
    },
    {
        "badge_key": "project_builder",
        "title": "Project Builder",
        "description": "Published real project work to your student portfolio.",
        "requirement": "Add at least 1 project to your student profile.",
        "icon": "Rocket",
    },
    {
        "badge_key": "team_player",
        "title": "Team Player",
        "description": "Connected with campus peers to collaborate on projects or clubs.",
        "requirement": "Establish at least 1 accepted peer connection or join a club team.",
        "icon": "Handshake",
    },
    {
        "badge_key": "skill_explorer",
        "title": "Skill Explorer",
        "description": "Built a multi-skill profile and actively closed skill gaps.",
        "requirement": "Register at least 3 skills or complete 2 skill-gap milestones.",
        "icon": "Sparkles",
    },
]


def sync_student_achievements(student: StudentProfile, commit: bool = True) -> list[dict]:
    """Verify student activities against DB records and award/return verified badges."""
    if not student:
        return []

    selected_apps = Application.query.filter_by(
        student_profile_id=student.id, status="Selected"
    ).count()

    accepted_opps = OpportunityApplication.query.filter_by(
        student_profile_id=student.id, status="Accepted"
    ).all()

    verified_certs = Certificate.query.filter_by(
        student_profile_id=student.id, verification_status="Verified"
    ).all()

    accepted_connections = StudentConnection.query.filter(
        ((StudentConnection.requester_profile_id == student.id) | (StudentConnection.target_profile_id == student.id)),
        StudentConnection.status == "Accepted",
    ).count()

    completed_gaps = SkillGapProgress.query.filter_by(
        student_profile_id=student.id, is_completed=True
    ).count()

    projects_count = len(student.projects or [])
    skills_count = len(student.skills or [])

    has_hackathon_opp = any(
        "hackathon" in ((oa.opportunity.category or "").lower() + " " + (oa.opportunity.title or "").lower())
        for oa in accepted_opps
        if oa.opportunity
    )
    has_hackathon_cert = any(
        "hackathon" in (c.title or "").lower() for c in verified_certs
    )

    verified_conditions = {
        "first_club_joined": (
            selected_apps >= 1,
            f"Verified by {selected_apps} accepted club membership(s)",
        ),
        "first_event_attended": (
            len(accepted_opps) >= 1 or len(verified_certs) >= 1,
            f"Verified by {len(accepted_opps)} accepted event(s) and {len(verified_certs)} verified certificate(s)",
        ),
        "hackathon_participant": (
            has_hackathon_opp or has_hackathon_cert,
            "Verified by Hackathon acceptance or verified Hackathon certificate",
        ),
        "project_builder": (
            projects_count >= 1,
            f"Verified by {projects_count} portfolio project(s)",
        ),
        "team_player": (
            accepted_connections >= 1 or selected_apps >= 1,
            f"Verified by {accepted_connections} peer connection(s) and {selected_apps} club membership(s)",
        ),
        "skill_explorer": (
            skills_count >= 3 or completed_gaps >= 2,
            f"Verified by {skills_count} registered skill(s) and {completed_gaps} completed milestone(s)",
        ),
    }

    existing_map = {
        a.badge_key: a
        for a in StudentAchievement.query.filter_by(student_profile_id=student.id).all()
    }

    changed = False
    for b_def in BADGE_DEFINITIONS:
        key = b_def["badge_key"]
        met, source = verified_conditions[key]
        if met and key not in existing_map:
            ach = StudentAchievement(
                student_profile_id=student.id,
                badge_key=key,
                title=b_def["title"],
                description=b_def["description"],
                verification_source=source,
            )
            db.session.add(ach)
            existing_map[key] = ach
            changed = True

    if changed and commit:
        db.session.commit()

    output = []
    for b_def in BADGE_DEFINITIONS:
        key = b_def["badge_key"]
        earned = existing_map.get(key)
        output.append(
            {
                "badge_key": key,
                "title": b_def["title"],
                "description": b_def["description"],
                "requirement": b_def["requirement"],
                "icon": b_def["icon"],
                "earned": earned is not None,
                "earned_at": earned.earned_at.isoformat() if earned and earned.earned_at else None,
                "verification_source": earned.verification_source if earned else None,
            }
        )
    return output
