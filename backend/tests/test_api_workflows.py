import io
from datetime import date, timedelta


def _auth_header(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def _login(client, email: str, password: str) -> str:
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.get_json()
    return res.get_json()["access_token"]


def test_health_check(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    data = res.get_json()
    assert data["status"] == "ok"
    assert data["backend"] == "connected"
    assert data["database"] == "connected"


def test_registration_security_and_auth_flow(client):
    # Prevent self-assigning admin role
    res_admin = client.post(
        "/api/auth/register",
        json={
            "full_name": "Sneaky User",
            "email": "sneaky@college.edu",
            "password": "Password123!",
            "role": "admin",
        },
    )
    assert res_admin.status_code == 403

    # Valid student registration
    res = client.post(
        "/api/auth/register",
        json={
            "full_name": "Aarav Sharma",
            "email": "aarav@college.edu",
            "password": "Password123!",
            "department": "CSE",
            "academic_year": "2nd Year",
        },
    )
    assert res.status_code == 201
    token = res.get_json()["access_token"]

    # Duplicate email fails
    dup = client.post(
        "/api/auth/register",
        json={
            "full_name": "Aarav Duplicate",
            "email": "aarav@college.edu",
            "password": "Password123!",
        },
    )
    assert dup.status_code == 409

    # Invalid login fails
    bad_login = client.post(
        "/api/auth/login",
        json={"email": "aarav@college.edu", "password": "WrongPassword!"},
    )
    assert bad_login.status_code == 401

    # Logout revokes token
    out = client.post("/api/auth/logout", headers=_auth_header(token))
    assert out.status_code == 200
    me_after = client.get("/api/auth/me", headers=_auth_header(token))
    assert me_after.status_code == 401


def test_end_to_end_student_club_head_and_admin_workflows(client, seeded_entities):
    admin_token = _login(client, seeded_entities["admin_email"], "AdminPass123!")
    head_token = _login(client, seeded_entities["head_email"], "HeadPass123!")
    head2_token = _login(client, seeded_entities["head2_email"], "HeadPass123!")

    # Admin creates approved club assigned to head1
    future = (date.today() + timedelta(days=30)).isoformat()
    past = (date.today() - timedelta(days=2)).isoformat()
    club_res = client.post(
        "/api/clubs",
        headers=_auth_header(admin_token),
        json={
            "name": "AI & Coding Club",
            "category": "AI/ML",
            "description": "Campus AI & full-stack engineering collective.",
            "interests": ["Artificial Intelligence", "Coding"],
            "club_head_id": seeded_entities["head_profile_id"],
            "department_eligibility": ["CSE", "ECE"],
            "academic_eligibility": ["All"],
            "expected_hours_per_week": 4,
            "application_deadline": future,
            "requirements": [
                {"skill_name": "Python", "required_proficiency": "Intermediate", "weight_importance": 1.5},
                {"skill_name": "SQL", "required_proficiency": "Beginner", "weight_importance": 1.0},
                {"skill_name": "Git", "required_proficiency": "Beginner", "weight_importance": 1.0},
                {"skill_name": "Machine Learning", "required_proficiency": "Beginner", "weight_importance": 1.2},
            ],
        },
    )
    assert club_res.status_code == 201
    club_id = club_res.get_json()["club"]["id"]

    # Head2 cannot edit Head1's club
    forbidden_edit = client.put(
        f"/api/clubs/{club_id}",
        headers=_auth_header(head2_token),
        json={"description": "Hijacked description"},
    )
    assert forbidden_edit.status_code == 403

    # Head1 creates open position (1 slot) and an expired position
    pos_res = client.post(
        "/api/positions",
        headers=_auth_header(head_token),
        json={
            "club_id": club_id,
            "title": "ML Developer",
            "description": "Work on student recommendation models.",
            "required_skills": ["Python", "SQL", "Machine Learning"],
            "total_slots": 1,
            "application_deadline": future,
        },
    )
    assert pos_res.status_code == 201
    pos_id = pos_res.get_json()["position"]["id"]

    expired_pos_res = client.post(
        "/api/positions",
        headers=_auth_header(head_token),
        json={
            "club_id": club_id,
            "title": "Expired Role",
            "description": "Deadline already passed.",
            "total_slots": 2,
            "application_deadline": past,
        },
    )
    assert expired_pos_res.status_code == 201
    expired_pos_id = expired_pos_res.get_json()["position"]["id"]

    # Admin publishes a workshop opportunity matching Git / ML
    opp_res = client.post(
        "/api/opportunities",
        headers=_auth_header(admin_token),
        json={
            "title": "Git & ML Bootcamp",
            "description": "Hands-on workshop on Git workflows and scikit-learn.",
            "organizer": "Campus Tech Center",
            "category": "Workshops",
            "start_date": future,
            "end_date": future,
            "registration_deadline": future,
            "required_skills": ["Git", "Machine Learning"],
            "mode": "Offline",
            "location": "Auditorium A",
        },
    )
    assert opp_res.status_code == 201
    opp_id = opp_res.get_json()["opportunity"]["id"]

    # Register student, complete profile, add Python + SQL skills
    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Priya Nair",
            "email": "priya@college.edu",
            "password": "Password123!",
            "department": "CSE",
            "academic_year": "2nd Year",
        },
    )
    stu_token = reg.get_json()["access_token"]

    prof_upd = client.put(
        "/api/students/profile",
        headers=_auth_header(stu_token),
        json={
            "college": "NIT Campus",
            "interests": ["Artificial Intelligence", "Coding"],
            "weekly_availability_hours": 6,
            "github_url": "https://github.com/priya",
            "projects": [{"title": "Flask API", "description": "Built REST service"}],
        },
    )
    assert prof_upd.status_code == 200
    assert prof_upd.get_json()["profile"]["completion_percentage"] >= 60

    client.post(
        "/api/students/skills",
        headers=_auth_header(stu_token),
        json={"skill_name": "Python", "proficiency": "Intermediate"},
    )
    client.post(
        "/api/students/skills",
        headers=_auth_header(stu_token),
        json={"skill_name": "SQL", "proficiency": "Beginner"},
    )

    # Reject invalid spoofed PDF upload
    bad_upload = client.post(
        "/api/certificates",
        headers=_auth_header(stu_token),
        data={
            "title": "Fake Cert",
            "issuing_organization": "Org",
            "related_skill": "Python",
            "issue_date": "2026-01-15",
            "file": (io.BytesIO(b"not actually a pdf"), "fake.pdf"),
        },
        content_type="multipart/form-data",
    )
    assert bad_upload.status_code == 400

    # Valid PDF upload + Admin verification
    good_upload = client.post(
        "/api/certificates",
        headers=_auth_header(stu_token),
        data={
            "title": "Python Bootcamp Certificate",
            "issuing_organization": "Coursera",
            "related_skill": "Python",
            "issue_date": "2026-01-15",
            "file": (io.BytesIO(b"%PDF-1.4\n%test pdf content"), "python_cert.pdf"),
        },
        content_type="multipart/form-data",
    )
    assert good_upload.status_code == 201
    cert_id = good_upload.get_json()["certificate"]["id"]

    verify_res = client.patch(
        f"/api/certificates/{cert_id}/review",
        headers=_auth_header(admin_token),
        json={"status": "Verified", "review_notes": "Valid credential"},
    )
    assert verify_res.status_code == 200
    assert verify_res.get_json()["certificate"]["verification_status"] == "Verified"

    # Recommendations & Skill Gap Analysis
    rec_res = client.get("/api/recommendations", headers=_auth_header(stu_token))
    assert rec_res.status_code == 200
    recs = rec_res.get_json()["recommendations"]
    assert len(recs) == 1
    assert recs[0]["is_eligible"] is True
    assert recs[0]["match_percentage"] >= 60
    assert "Python" in [s["skill_name"] for s in recs[0]["matching_skills"]]
    assert "Git" in [s["skill_name"] for s in recs[0]["missing_skills"]]

    gap_res = client.get(f"/api/clubs/{club_id}/skill-gap", headers=_auth_header(stu_token))
    assert gap_res.status_code == 200
    gap = gap_res.get_json()["skill_gap"]
    assert len(gap["available_skills"]) == 2
    assert len(gap["missing_skills"]) == 2
    assert any(w["id"] == opp_id for w in gap["suggested_workshops"])

    # Cannot apply to expired position
    exp_apply = client.post(
        "/api/applications",
        headers=_auth_header(stu_token),
        json={"position_id": expired_pos_id, "short_introduction": "I want to join this expired role."},
    )
    assert exp_apply.status_code == 400

    # Apply to open position + duplicate blocked
    app_res = client.post(
        "/api/applications",
        headers=_auth_header(stu_token),
        json={"position_id": pos_id, "short_introduction": "Excited to contribute Python and SQL skills!"},
    )
    assert app_res.status_code == 201
    app_id = app_res.get_json()["application"]["id"]

    dup_apply = client.post(
        "/api/applications",
        headers=_auth_header(stu_token),
        json={"position_id": pos_id, "short_introduction": "Applying again."},
    )
    assert dup_apply.status_code == 409

    # Club Head shortlists then selects student -> position becomes Filled
    shortlist_res = client.patch(
        f"/api/applications/{app_id}/status",
        headers=_auth_header(head_token),
        json={"status": "Shortlisted", "internal_comments": "Strong Python base", "rating": 5},
    )
    assert shortlist_res.status_code == 200

    select_res = client.patch(
        f"/api/applications/{app_id}/status",
        headers=_auth_header(head_token),
        json={"status": "Selected", "internal_comments": "Welcome aboard!"},
    )
    assert select_res.status_code == 200

    club_after = client.get(f"/api/clubs/{club_id}").get_json()["club"]
    pos_after = [p for p in club_after["positions"] if p["id"] == pos_id][0]
    assert pos_after["status"] == "Filled"
    assert pos_after["filled_slots"] == 1

    # Student bookmark opportunity & check notifications
    save_res = client.post(f"/api/opportunities/{opp_id}/save", headers=_auth_header(stu_token))
    assert save_res.status_code == 201
    assert save_res.get_json()["is_saved"] is True

    notif_res = client.get("/api/notifications", headers=_auth_header(stu_token))
    assert notif_res.status_code == 200
    assert notif_res.get_json()["unread_count"] >= 2

    # Admin analytics dashboard
    dash_res = client.get("/api/admin/dashboard", headers=_auth_header(admin_token))
    assert dash_res.status_code == 200
    assert dash_res.get_json()["summary"]["total_applications"] == 1
    assert dash_res.get_json()["summary"]["selection_rate_percentage"] == 100.0

    # Club Head overview & applicant list
    my_clubs_res = client.get("/api/clubs/my", headers=_auth_header(head_token))
    assert my_clubs_res.status_code == 200
    assert my_clubs_res.get_json()["stats"]["selected_applications"] == 1

    club_apps_res = client.get(f"/api/applications/club/{club_id}", headers=_auth_header(head_token))
    assert club_apps_res.status_code == 200
    assert len(club_apps_res.get_json()["applications"]) == 1

    # Reports & Admin resolution + Audit logs + Public stats
    rep_res = client.post(
        "/api/reports",
        headers=_auth_header(stu_token),
        json={
            "report_type": "platform_suggestion",
            "subject": "Dark theme looks great",
            "description": "Love the skill gap breakdown feature!",
        },
    )
    assert rep_res.status_code == 201
    rep_id = rep_res.get_json()["report"]["id"]

    res_rep = client.patch(
        f"/api/admin/reports/{rep_id}",
        headers=_auth_header(admin_token),
        json={"status": "Resolved", "resolution_notes": "Thank you!"},
    )
    assert res_rep.status_code == 200
    assert res_rep.get_json()["report"]["status"] == "Resolved"

    logs_res = client.get("/api/admin/audit-logs", headers=_auth_header(admin_token))
    assert logs_res.status_code == 200
    assert len(logs_res.get_json()["audit_logs"]) >= 3

    pub_stats = client.get("/api/public/stats")
    assert pub_stats.status_code == 200
    assert pub_stats.get_json()["clubs_count"] == 1

    # Password reset workflow
    forgot = client.post("/api/auth/forgot-password", json={"email": "priya@college.edu"})
    assert forgot.status_code == 200
    reset_tok = forgot.get_json().get("dev_reset_token")
    assert reset_tok
    reset = client.post(
        "/api/auth/reset-password",
        json={"token": reset_tok, "new_password": "NewPassword456!"},
    )
    assert reset.status_code == 200
    new_login = _login(client, "priya@college.edu", "NewPassword456!")
    assert new_login


def test_manual_club_leader_email_notification(app, client, seeded_entities):
    admin_token = _login(client, seeded_entities["admin_email"], "AdminPass123!")
    future = (date.today() + timedelta(days=20)).isoformat()

    # Admin creates Dance Club with manually entered leader email
    club_res = client.post(
        "/api/clubs",
        headers=_auth_header(admin_token),
        json={
            "name": "Campus Dance Crew",
            "category": "Dance",
            "description": "Contemporary and hip-hop campus dance crew.",
            "leader_name": "Ananya Rao",
            "leader_email": "dance.leader@college.edu",
            "application_deadline": future,
        },
    )
    assert club_res.status_code == 201
    club_data = club_res.get_json()["club"]
    assert club_data["leader_email"] == "dance.leader@college.edu"
    club_id = club_data["id"]

    pos_res = client.post(
        "/api/positions",
        headers=_auth_header(admin_token),
        json={
            "club_id": club_id,
            "title": "Choreographer",
            "description": "Lead dance routines.",
            "total_slots": 2,
            "application_deadline": future,
        },
    )
    assert pos_res.status_code == 201
    pos_id = pos_res.get_json()["position"]["id"]

    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Sani Student",
            "email": "sani.dance@college.edu",
            "password": "Password123!",
        },
    )
    stu_token = reg.get_json()["access_token"]

    apply_res = client.post(
        "/api/applications",
        headers=_auth_header(stu_token),
        json={
            "position_id": pos_id,
            "short_introduction": "I have 4 years of contemporary and hip-hop experience.",
        },
    )
    assert apply_res.status_code == 201
    assert apply_res.get_json()["leader_email_sent"] is True

    sent_emails = app.config.get("SENT_TEST_EMAILS", [])
    assert any(
        m["to"] == "dance.leader@college.edu" and "Sani Student" in m["subject"]
        for m in sent_emails
    )
    assert any(m["to"] == "sani.dance@college.edu" and "Welcome" in m["subject"] for m in sent_emails)


def test_architecture_craft_opportunity_recommendations_and_student_email(app, client, seeded_entities):
    admin_token = _login(client, seeded_entities["admin_email"], "AdminPass123!")
    future = (date.today() + timedelta(days=20)).isoformat()

    opp_res = client.post(
        "/api/opportunities",
        headers=_auth_header(admin_token),
        json={
            "title": "National Stage & Craft Design Exhibition",
            "organizer": "Regional Arts Council",
            "category": "Architecture & Stage Design",
            "description": "Design stage crafts and backdrops for professional dancers outside campus.",
            "start_date": future,
            "end_date": future,
            "registration_deadline": future,
            "eligibility": "Architecture & Design students",
            "required_skills": ["Architecture", "Design & Crafts", "Stage Design"],
            "mode": "Offline",
            "location": "City Convention Hall",
        },
    )
    assert opp_res.status_code == 201
    opp_id = opp_res.get_json()["opportunity"]["id"]

    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Kiran Arch",
            "email": "kiran.arch@college.edu",
            "password": "Password123!",
            "department": "Architecture",
        },
    )
    stu_token = reg.get_json()["access_token"]

    skill_res = client.post(
        "/api/students/skills",
        headers=_auth_header(stu_token),
        json={
            "skill_name": "Design and craft",
            "category": "Design & Craft",
            "proficiency": "Intermediate",
        },
    )
    assert skill_res.status_code == 201
    assert skill_res.get_json()["matched_opportunities_count"] >= 1
    assert skill_res.get_json()["opportunities_email_sent"] is True

    rec_opps = client.get("/api/opportunities/recommended", headers=_auth_header(stu_token))
    assert rec_opps.status_code == 200
    items = rec_opps.get_json()["recommended_opportunities"]
    assert any(o["id"] == opp_id for o in items)

    interest_res = client.post(
        f"/api/opportunities/{opp_id}/interest", headers=_auth_header(stu_token)
    )
    assert interest_res.status_code == 200
    assert interest_res.get_json()["email_sent"] is True

    sent_emails = app.config.get("SENT_TEST_EMAILS", [])
    assert any(
        m["to"] == "kiran.arch@college.edu" and "Stage & Craft" in m["body_text"]
        for m in sent_emails
    )


def test_community_login_history_and_peer_activity(app, client, seeded_entities):
    from datetime import datetime, timedelta, timezone
    from app.extensions import db
    from app.models import Club, ClubPosition, LoginHistory, User

    admin_token = _login(client, seeded_entities["admin_email"], "AdminPass123!")
    future = (date.today() + timedelta(days=20)).isoformat()

    club_res = client.post(
        "/api/clubs",
        headers=_auth_header(admin_token),
        json={
            "name": "Stage & Dance Guild",
            "category": "Dance",
            "description": "Campus dance & stage design guild.",
            "application_deadline": future,
        },
    )
    club_id = club_res.get_json()["club"]["id"]
    pos_id = client.post(
        "/api/positions",
        headers=_auth_header(admin_token),
        json={"club_id": club_id, "title": "Stage Crafter", "description": "Craft stage props", "total_slots": 3},
    ).get_json()["position"]["id"]

    # Register an old/existing user and backdate created_at
    old_reg = client.post(
        "/api/auth/register",
        json={"full_name": "Old Member", "email": "old@college.edu", "password": "Password123!", "department": "Architecture"},
    )
    old_token = old_reg.get_json()["access_token"]
    client.post(
        "/api/students/skills",
        headers=_auth_header(old_token),
        json={"skill_name": "Stage Design", "category": "Architecture & Stage", "proficiency": "Advanced"},
    )
    client.put(
        "/api/students/profile",
        headers=_auth_header(old_token),
        json={"interests": ["Dance", "Stage Design"]},
    )
    client.post(
        "/api/applications",
        headers=_auth_header(old_token),
        json={"position_id": pos_id, "short_introduction": "I design stage sets for dancers."},
    )
    _login(client, "old@college.edu", "Password123!")

    with app.app_context():
        old_u = User.query.filter_by(email="old@college.edu").first()
        old_u.created_at = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=5)
        db.session.commit()

    # Register a new user and check community activity
    new_reg = client.post(
        "/api/auth/register",
        json={"full_name": "New Member", "email": "new@college.edu", "password": "Password123!"},
    )
    new_token = new_reg.get_json()["access_token"]

    act = client.get("/api/community/activity?scope=old", headers=_auth_header(new_token))
    assert act.status_code == 200
    data = act.get_json()
    assert data["stats"]["new_users_logged_in_today"] >= 1
    assert len(data["users_activity"]) == 1
    old_row = data["users_activity"][0]
    assert old_row["full_name"] == "Old Member"
    assert old_row["login_count"] >= 2
    assert len(old_row["recent_logins"]) >= 2
    assert old_row["clubs_applied"][0]["club_name"] == "Stage & Dance Guild"
    assert old_row["skills"][0]["skill_name"] == "Stage Design"
    assert "Dance" in old_row["interests"]
    assert "email" not in old_row

    # Public /history view also loads safely without exposing private fields
    pub_act = client.get("/api/community/activity")
    assert pub_act.status_code == 200
    assert pub_act.get_json()["stats"]["total_registered_students"] >= 2


def test_interest_based_expert_skill_gaps_and_completion(client, seeded_entities):
    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Dancer Student",
            "email": "dancer@college.edu",
            "password": "Password123!",
        },
    )
    stu_token = reg.get_json()["access_token"]

    # Student enters Dance interest ONLY
    client.put(
        "/api/students/profile",
        headers=_auth_header(stu_token),
        json={"interests": ["Dance"], "preferred_categories": ["Dance"]},
    )

    gaps_res = client.get("/api/students/skill-gaps/my", headers=_auth_header(stu_token))
    assert gaps_res.status_code == 200
    report = gaps_res.get_json()["skill_gap_report"]
    assert report["matched_domains"] == ["Dance"]
    gap_names = [g["skill_name"] for g in report["remaining_gaps"]]
    assert "Choreography" in gap_names
    assert "Python" not in gap_names  # Unrelated domain skills excluded

    # Student marks Choreography completed during club journey
    done_res = client.post(
        "/api/students/skill-gaps/complete",
        headers=_auth_header(stu_token),
        json={"skill_name": "Choreography", "domain": "Dance", "notes": "Mastered in club"},
    )
    assert done_res.status_code == 200
    updated_report = done_res.get_json()["skill_gap_report"]
    assert all(g["skill_name"] != "Choreography" for g in updated_report["remaining_gaps"])
    assert any(c["skill_name"] == "Choreography" for c in updated_report["completed_gaps"])
    progress_id = updated_report["completed_gaps"][0]["progress_id"]

    # Reopen works cleanly
    reopen_res = client.delete(
        f"/api/students/skill-gaps/complete/{progress_id}",
        headers=_auth_header(stu_token),
    )
    assert reopen_res.status_code == 200
    assert any(
        g["skill_name"] == "Choreography"
        for g in reopen_res.get_json()["skill_gap_report"]["remaining_gaps"]
    )


def test_database_url_ssl_normalization_and_wsgi_entrypoint(monkeypatch):
    from config import _build_engine_options, _split_database_url_and_ssl
    import wsgi

    cleaned, ssl_on, ssl_ca = _split_database_url_and_ssl(
        "mysql://user:pass@db.example.com:25060/club_connect?ssl-mode=REQUIRED&charset=utf8mb4"
    )
    assert cleaned == "mysql+pymysql://user:pass@db.example.com:25060/club_connect?charset=utf8mb4"
    assert ssl_on is True
    assert ssl_ca is None

    monkeypatch.delenv("MYSQL_SSL_CA", raising=False)
    monkeypatch.delenv("MYSQL_SSL", raising=False)
    opts = _build_engine_options(cleaned, ssl_on, ssl_ca)
    assert opts["connect_args"] == {"connect_timeout": 10, "ssl": {"check_hostname": False}}

    monkeypatch.setenv("MYSQL_SSL", "true")
    opts_env = _build_engine_options("mysql+pymysql://u:p@h:3306/db")
    assert opts_env["connect_args"] == {"connect_timeout": 10, "ssl": {"check_hostname": False}}

    pg_clean, pg_ssl, _ = _split_database_url_and_ssl(
        "postgresql://user:pass@ep-demo.aws.neon.tech/neondb?sslmode=require&channel_binding=require"
    )
    assert pg_clean == "postgresql+pg8000://user:pass@ep-demo.aws.neon.tech/neondb"
    assert pg_ssl is True
    pg_opts = _build_engine_options(pg_clean, pg_ssl, None)
    assert "ssl_context" in pg_opts["connect_args"]

    supa_clean, supa_ssl, _ = _split_database_url_and_ssl(
        "postgres://postgres.projref:secret@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=require&supa=base-pooler.x&pgbouncer=true"
    )
    assert supa_clean == "postgresql+pg8000://postgres.projref:secret@aws-0-ap-south-1.pooler.supabase.com:6543/postgres"
    assert supa_ssl is True
    supa_opts = _build_engine_options(supa_clean, supa_ssl, None, uses_pooler=True)
    assert "ssl_context" in supa_opts["connect_args"]
    assert supa_opts["poolclass"].__name__ == "NullPool"

    assert wsgi.app is not None
    wsgi_client = wsgi.app.test_client()
    docs_res = wsgi_client.get("/api/docs")
    assert docs_res.status_code == 200
    assert "Club Connect REST API" in docs_res.get_json()["name"]


def test_opportunity_category_email_routing_duplicate_prevention_and_smtp_honesty(app, client, seeded_entities):
    admin_token = _login(client, seeded_entities["admin_email"], "AdminPass123!")
    future = (date.today() + timedelta(days=15)).isoformat()

    # Create a Sports opportunity, a Coding opportunity, and an Unconfigured category opportunity
    sports_opp = client.post(
        "/api/opportunities",
        headers=_auth_header(admin_token),
        json={
            "title": "Inter-College Cricket & Badminton Meet",
            "organizer": "Campus Sports Board",
            "category": "Cricket",
            "description": "Regional cricket, football, badminton and volleyball tournament.",
            "start_date": future,
            "end_date": future,
            "registration_deadline": future,
            "required_skills": ["Athletics & Endurance"],
            "mode": "Offline",
            "location": "Main Stadium",
        },
    ).get_json()["opportunity"]

    coding_opp = client.post(
        "/api/opportunities",
        headers=_auth_header(admin_token),
        json={
            "title": "National Web Development & AI/ML Hackathon",
            "organizer": "DevLeague",
            "category": "Hackathons",
            "description": "Full-stack coding and machine learning competition.",
            "start_date": future,
            "end_date": future,
            "registration_deadline": future,
            "required_skills": ["Python", "React"],
            "mode": "Online",
        },
    ).get_json()["opportunity"]

    other_opp = client.post(
        "/api/opportunities",
        headers=_auth_header(admin_token),
        json={
            "title": "Campus Potters Guild Showcase",
            "organizer": "Pottery Collective",
            "category": "Ceramics",
            "description": "Handmade pottery exhibition.",
            "start_date": future,
            "end_date": future,
            "registration_deadline": future,
            "required_skills": [],
            "mode": "Offline",
        },
    ).get_json()["opportunity"]

    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Rohan Verma",
            "email": "rohan@college.edu",
            "password": "Password123!",
            "department": "CSE",
            "academic_year": "2nd Year",
        },
    )
    stu_token = reg.get_json()["access_token"]

    # Apply to Sports -> routes to basavanth677@gmail.com
    app.config["SENT_TEST_EMAILS"] = []
    res_sports = client.post(
        f"/api/opportunities/{sports_opp['id']}/apply",
        headers=_auth_header(stu_token),
        json={"notes": "Varsity bowler"},
    )
    assert res_sports.status_code == 201
    s_data = res_sports.get_json()
    assert s_data["coordinator_email"] == "basavanth677@gmail.com"
    assert s_data["coordinator_email_sent"] is True
    assert s_data["routing_group"] == "sports"

    # Clicking Apply a second time prevents duplicate notification!
    dup_sports = client.post(
        f"/api/opportunities/{sports_opp['id']}/apply",
        headers=_auth_header(stu_token),
    )
    assert dup_sports.status_code == 409
    assert dup_sports.get_json()["duplicate_prevented"] is True

    # Apply to Coding -> routes to anilrk9945@gmail.com
    res_coding = client.post(
        f"/api/opportunities/{coding_opp['id']}/apply",
        headers=_auth_header(stu_token),
    )
    assert res_coding.status_code == 201
    c_data = res_coding.get_json()
    assert c_data["coordinator_email"] == "anilrk9945@gmail.com"
    assert c_data["coordinator_email_sent"] is True
    assert c_data["routing_group"] == "coding"

    # Apply to unconfigured category -> reports clear configuration message, does not fake sent=True
    res_other = client.post(
        f"/api/opportunities/{other_opp['id']}/apply",
        headers=_auth_header(stu_token),
    )
    assert res_other.status_code == 201
    o_data = res_other.get_json()
    assert o_data["coordinator_email"] is None
    assert o_data["coordinator_email_sent"] is False
    assert "No coordinator email" in o_data["coordinator_email_status"]

    # Verify non-testing mode without SMTP credentials NEVER falsely reports email_sent=True
    orig_testing = app.config["TESTING"]
    try:
        app.config["TESTING"] = False
        app.config["MAIL_SERVER"] = ""
        app.config["MAIL_USERNAME"] = ""
        app.config["MAIL_PASSWORD"] = ""
        from app.services.email_service import send_email

        with app.app_context():
            sent_ok, err_msg = send_email("anilrk9945@gmail.com", "Test", "Body")
            assert sent_ok is False
            assert "SMTP credentials are not configured" in err_msg
    finally:
        app.config["TESTING"] = orig_testing

    # Admin updates status to Accepted -> triggers student achievement badge
    opp_app_id = c_data["application"]["id"]
    upd_status = client.patch(
        f"/api/opportunities/applications/{opp_app_id}/status",
        headers=_auth_header(admin_token),
        json={"status": "Accepted"},
    )
    assert upd_status.status_code == 200
    assert upd_status.get_json()["application"]["status"] == "Accepted"

    hist = client.get("/api/students/history", headers=_auth_header(stu_token))
    assert hist.status_code == 200
    h_data = hist.get_json()
    assert len(h_data["opportunity_applications"]) == 3
    earned_keys = {b["badge_key"] for b in h_data["achievements"] if b["earned"]}
    assert "hackathon_participant" in earned_keys
    assert "first_event_attended" in earned_keys


def test_ai_recommendation_matcher_team_finder_and_homepage_bundle(client):
    from app.cli import seed_catalog_data

    # Seed catalog clubs & skills
    with client.application.app_context():
        seed_catalog_data()

    # Register two students with complementary skills
    s1 = client.post(
        "/api/auth/register",
        json={
            "full_name": "AI Student",
            "email": "ai.student@college.edu",
            "password": "Password123!",
            "department": "CSE",
            "academic_year": "2nd Year",
        },
    ).get_json()["access_token"]
    client.post("/api/students/skills", headers=_auth_header(s1), json={"skill_name": "Python", "proficiency": "Intermediate"})
    client.post("/api/students/skills", headers=_auth_header(s1), json={"skill_name": "Machine Learning", "proficiency": "Beginner"})

    s2_res = client.post(
        "/api/auth/register",
        json={
            "full_name": "Web Designer",
            "email": "web.designer@college.edu",
            "password": "Password123!",
            "department": "Design & Media",
            "academic_year": "2nd Year",
        },
    ).get_json()
    s2 = s2_res["access_token"]
    s2_profile_id = s2_res["user"]["student_profile"]["id"]
    client.post("/api/students/skills", headers=_auth_header(s2), json={"skill_name": "React", "proficiency": "Intermediate"})
    client.post("/api/students/skills", headers=_auth_header(s2), json={"skill_name": "UI/UX Design", "proficiency": "Intermediate"})

    # Interactive AI recommendation match for Python, AI, ML
    match_res = client.post(
        "/api/recommendations/match",
        headers=_auth_header(s1),
        json={
            "technical_skills": ["Python", "Machine Learning"],
            "non_technical_skills": ["Team Coordination"],
            "interests": ["Artificial Intelligence", "Machine Learning", "Coding", "Data Science", "Robotics"],
            "hobbies": ["Hackathons"],
            "department": "CSE",
            "academic_year": "2nd Year",
            "experience_level": "Intermediate",
            "career_goals": "Build AI and robotics products",
            "preferred_activities": ["ML Model Workshops", "Weekly Code Jams"],
        },
    )
    assert match_res.status_code == 200
    m_data = match_res.get_json()
    assert m_data["saved_to_history"] is True
    top_names = [r["club"]["name"] for r in m_data["recommendations"][:5]]
    assert any("AI" in n for n in top_names)
    assert any("Coding" in n for n in top_names)
    assert any("Data Science" in n for n in top_names)

    # Recommendation history saved
    rec_hist = client.get("/api/recommendations/history", headers=_auth_header(s1))
    assert rec_hist.status_code == 200
    assert len(rec_hist.get_json()["history"]) >= 1

    # Team finder finds complementary Web/UIUX peer without exposing hidden email
    tf_res = client.get("/api/community/team-finder", headers=_auth_header(s1))
    assert tf_res.status_code == 200
    teammates = tf_res.get_json()["teammates"]
    assert any(t["full_name"] == "Web Designer" for t in teammates)
    web_peer = next(t for t in teammates if t["full_name"] == "Web Designer")
    assert web_peer["email"] is None
    assert "React" in web_peer["complementary_skills"]

    # Send & accept connection
    conn_req = client.post(
        "/api/community/connect",
        headers=_auth_header(s1),
        json={"target_profile_id": s2_profile_id, "message": "Let's team up for the hackathon!"},
    )
    assert conn_req.status_code == 201
    conn_id = conn_req.get_json()["connection"]["id"]

    acc_res = client.patch(
        f"/api/community/connections/{conn_id}",
        headers=_auth_header(s2),
        json={"status": "Accepted"},
    )
    assert acc_res.status_code == 200

    # Homepage bundle works in 1 fast call
    home_res = client.get("/api/public/homepage")
    assert home_res.status_code == 200
    home_data = home_res.get_json()
    assert home_data["stats"]["clubs_count"] >= 9
    assert len(home_data["popular_clubs"]) >= 8
    assert len(home_data["upcoming_events"]) >= 1


def test_real_smtp_delivery_and_mail_test_mode_boolean_parsing(app, client, seeded_entities, monkeypatch):
    import smtplib
    from config import parse_bool
    from app.services.email_service import verify_smtp_connection

    assert parse_bool("false") is False
    assert parse_bool("FALSE") is False
    assert parse_bool("0") is False
    assert parse_bool("no") is False
    assert parse_bool("") is False
    assert parse_bool(False) is False
    assert parse_bool("true") is True
    assert parse_bool("1") is True
    assert parse_bool(True) is True

    received_messages = []
    smtp_events = []

    class FakeSMTP:
        def __init__(self, host, port, timeout=None):
            self.host = host
            self.port = port
            self.timeout = timeout
            smtp_events.append(("connect", host, port))

        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

        def ehlo(self):
            smtp_events.append(("ehlo",))

        def starttls(self):
            smtp_events.append(("starttls",))

        def login(self, user, password):
            smtp_events.append(("login", user, password))

        def noop(self):
            smtp_events.append(("noop",))

        def send_message(self, msg):
            received_messages.append(
                {
                    "from": msg["From"],
                    "to": msg["To"],
                    "reply_to": msg["Reply-To"],
                    "subject": msg["Subject"],
                    "body": msg.get_content(),
                }
            )
            return {}

    monkeypatch.setattr(smtplib, "SMTP", FakeSMTP)

    admin_token = _login(client, seeded_entities["admin_email"], "AdminPass123!")
    future = (date.today() + timedelta(days=10)).isoformat()
    coding_opp = client.post(
        "/api/opportunities",
        headers=_auth_header(admin_token),
        json={
            "title": "Real SMTP Coding Challenge",
            "organizer": "Tech Guild",
            "category": "Coding competitions",
            "description": "Live SMTP routing check",
            "start_date": future,
            "end_date": future,
            "registration_deadline": future,
            "required_skills": ["Python"],
            "mode": "Online",
        },
    ).get_json()["opportunity"]

    stu_token = client.post(
        "/api/auth/register",
        json={
            "full_name": "Live SMTP Student",
            "email": "live.student@college.edu",
            "password": "Password123!",
            "department": "CSE",
        },
    ).get_json()["access_token"]

    orig = {
        k: app.config.get(k)
        for k in (
            "TESTING",
            "MAIL_TEST_MODE",
            "MAIL_SERVER",
            "MAIL_PORT",
            "MAIL_USE_TLS",
            "MAIL_USE_SSL",
            "MAIL_USERNAME",
            "MAIL_PASSWORD",
            "MAIL_FROM",
            "MAIL_DEFAULT_SENDER",
        )
    }
    try:
        # Test string "false" is NOT treated as True, and SMTP delivery invokes login + send_message
        app.config["TESTING"] = False
        app.config["MAIL_TEST_MODE"] = "false"
        app.config["MAIL_SERVER"] = "smtp.gmail.com"
        app.config["MAIL_PORT"] = 587
        app.config["MAIL_USE_TLS"] = True
        app.config["MAIL_USE_SSL"] = False
        app.config["MAIL_USERNAME"] = "smtp-sender@college.edu"
        app.config["MAIL_PASSWORD"] = "abcd efgh ijkl mnop"
        app.config["MAIL_FROM"] = "Club Connect <smtp-sender@college.edu>"
        app.config["MAIL_DEFAULT_SENDER"] = app.config["MAIL_FROM"]

        with app.app_context():
            ok, msg = verify_smtp_connection()
            assert ok is True, msg
        assert ("starttls",) in smtp_events
        assert ("login", "smtp-sender@college.edu", "abcdefghijklmnop") in smtp_events

        res = client.post(
            f"/api/opportunities/{coding_opp['id']}/apply",
            headers=_auth_header(stu_token),
            json={"notes": "Testing real SMTP delivery"},
        )
        assert res.status_code == 201
        data = res.get_json()
        assert data["mail_test_mode"] is False
        assert data["delivery_mode"] == "live_smtp"
        assert data["coordinator_email"] == "anilrk9945@gmail.com"
        assert data["coordinator_email_sent"] is True
        assert data["email_sent"] is True

        rcpts_flat = [m["to"] for m in received_messages]
        assert "anilrk9945@gmail.com" in rcpts_flat
        assert "live.student@college.edu" in rcpts_flat

        # Verify Admin email-status?verify=true does not expose password
        status_res = client.get("/api/admin/email-status?verify=true", headers=_auth_header(admin_token))
        assert status_res.status_code == 200
        status_json = status_res.get_json()
        assert status_json["smtp_verified"] is True
        assert status_json["mail_test_mode"] is False
        assert "abcdefghijklmnop" not in str(status_json)
        assert "abcd efgh" not in str(status_json)

        # Now verify MAIL_TEST_MODE="true" blocks live SMTP and reports honest test_mode status
        app.config["MAIL_TEST_MODE"] = "true"
        count_before = len(received_messages)
        sports_opp = client.post(
            "/api/opportunities",
            headers=_auth_header(admin_token),
            json={
                "title": "Test Mode Sports Cup",
                "organizer": "Sports Board",
                "category": "Sports competitions",
                "description": "Test mode check",
                "start_date": future,
                "end_date": future,
                "registration_deadline": future,
                "mode": "Offline",
            },
        ).get_json()["opportunity"]

        test_mode_res = client.post(
            f"/api/opportunities/{sports_opp['id']}/apply",
            headers=_auth_header(stu_token),
        )
        assert test_mode_res.status_code == 201
        tm_data = test_mode_res.get_json()
        assert tm_data["mail_test_mode"] is True
        assert tm_data["delivery_mode"] == "test_mode"
        assert tm_data["coordinator_email"] == "basavanth677@gmail.com"
        assert tm_data["coordinator_email_sent"] is False
        assert tm_data["email_sent"] is False
        assert len(received_messages) == count_before
    finally:
        for k, v in orig.items():
            app.config[k] = v


def test_category_first_routing_and_outbox_retry_workflow(app, client, seeded_entities, monkeypatch):
    import smtplib
    from app.services.email_service import classify_opportunity_routing_group

    # Structured category must take priority over title keywords
    assert classify_opportunity_routing_group("Photography", "Campus Sports Photography Contest") == "other"
    assert classify_opportunity_routing_group("Literature", "Essay on Artificial Intelligence") == "other"
    assert classify_opportunity_routing_group("Cricket", "Annual College Tournament") == "sports"
    assert classify_opportunity_routing_group("Web Development", "Campus Portal Sprint") == "coding"
    assert classify_opportunity_routing_group("Data Science", "Predictive Analytics Cup") == "coding"

    admin_token = _login(client, seeded_entities["admin_email"], "AdminPass123!")
    future = (date.today() + timedelta(days=12)).isoformat()
    opp = client.post(
        "/api/opportunities",
        headers=_auth_header(admin_token),
        json={
            "title": "Athletics & Track Trials",
            "organizer": "Sports Board",
            "category": "Athletics",
            "description": "Track trials",
            "start_date": future,
            "end_date": future,
            "registration_deadline": future,
            "mode": "Offline",
        },
    ).get_json()["opportunity"]

    stu_token = client.post(
        "/api/auth/register",
        json={
            "full_name": "Retry Tester",
            "email": "retry.tester@college.edu",
            "password": "Password123!",
        },
    ).get_json()["access_token"]

    # Unauthorized student cannot access admin email diagnostics
    assert client.get("/api/admin/email-status", headers=_auth_header(stu_token)).status_code == 403
    assert client.get("/api/admin/email-notifications", headers=_auth_header(stu_token)).status_code == 403

    should_fail = True
    delivered = []

    class ToggleSMTP:
        def __init__(self, host, port, timeout=None):
            if should_fail:
                raise smtplib.SMTPConnectError(421, "Temporary outage")

        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

        def ehlo(self):
            pass

        def starttls(self):
            pass

        def login(self, u, p):
            pass

        def send_message(self, msg):
            delivered.append(msg["To"])
            return {}

    monkeypatch.setattr(smtplib, "SMTP", ToggleSMTP)
    orig = {
        k: app.config.get(k)
        for k in ("TESTING", "MAIL_TEST_MODE", "MAIL_SERVER", "MAIL_PORT", "MAIL_USERNAME", "MAIL_PASSWORD", "MAIL_FROM")
    }
    try:
        app.config["TESTING"] = False
        app.config["MAIL_TEST_MODE"] = False
        app.config["MAIL_SERVER"] = "smtp.gmail.com"
        app.config["MAIL_PORT"] = 587
        app.config["MAIL_USERNAME"] = "sender@college.edu"
        app.config["MAIL_PASSWORD"] = "app-pass"
        app.config["MAIL_FROM"] = "Club Connect <sender@college.edu>"

        # Apply during SMTP outage -> application MUST still save, outbox logs 'failed'
        res = client.post(f"/api/opportunities/{opp['id']}/apply", headers=_auth_header(stu_token))
        assert res.status_code == 201
        assert res.get_json()["coordinator_email_sent"] is False
        assert res.get_json()["has_applied"] is True

        logs_res = client.get("/api/admin/email-notifications?status=failed", headers=_auth_header(admin_token))
        assert logs_res.status_code == 200
        failed_logs = logs_res.get_json()["notifications"]
        coord_log = next(l for l in failed_logs if l["recipient_email"] == "basavanth677@gmail.com")

        # SMTP recovers -> admin retries failed notification
        should_fail = False
        retry_res = client.post(
            f"/api/admin/email-notifications/{coord_log['id']}/retry",
            headers=_auth_header(admin_token),
        )
        assert retry_res.status_code == 200
        assert retry_res.get_json()["email_sent"] is True
        assert retry_res.get_json()["notification"]["status"] == "sent"
        assert "basavanth677@gmail.com" in delivered

        # Retrying an already-sent notification does not duplicate send
        count_before = len(delivered)
        repeat_retry = client.post(
            f"/api/admin/email-notifications/{coord_log['id']}/retry",
            headers=_auth_header(admin_token),
        )
        assert repeat_retry.status_code == 200
        assert len(delivered) == count_before
    finally:
        for k, v in orig.items():
            app.config[k] = v


def test_google_login_login_email_and_default_coordinator_fallback(app, client, monkeypatch):
    from app.routes import auth as auth_routes

    # 1) Unconfigured Google Sign-In returns clear 503 and auth/config reports disabled
    orig_gid = app.config.get("GOOGLE_CLIENT_ID")
    orig_default_coord = app.config.get("DEFAULT_COORDINATOR_EMAIL")
    try:
        app.config["GOOGLE_CLIENT_ID"] = ""
        cfg_res = client.get("/api/auth/config")
        assert cfg_res.status_code == 200
        assert cfg_res.get_json()["google_enabled"] is False

        unconf_res = client.post("/api/auth/google", json={"credential": "fake-token"})
        assert unconf_res.status_code == 503
        assert unconf_res.get_json()["code"] == "GOOGLE_NOT_CONFIGURED"

        # 2) Configured Google Sign-In auto-creates student, sends welcome email + in-app notification
        app.config["GOOGLE_CLIENT_ID"] = "test-google-client-id.apps.googleusercontent.com"
        app.config["SENT_TEST_EMAILS"] = []

        monkeypatch.setattr(
            auth_routes,
            "_verify_google_id_token",
            lambda _cred, _cid: {
                "iss": "https://accounts.google.com",
                "email": "google.student@college.edu",
                "email_verified": True,
                "name": "Google Student",
                "picture": "https://lh3.googleusercontent.com/avatar.png",
            },
        )
        cfg_on = client.get("/api/auth/config")
        assert cfg_on.status_code == 200
        assert cfg_on.get_json()["google_enabled"] is True

        g_signup = client.post("/api/auth/google", json={"credential": "valid-id-token"})
        assert g_signup.status_code == 201
        g_data = g_signup.get_json()
        assert g_data["is_new_user"] is True
        assert g_data["welcome_email_sent"] is True
        assert any(m["to"] == "google.student@college.edu" and "Welcome" in m["subject"] for m in app.config["SENT_TEST_EMAILS"])

        notifs = client.get("/api/notifications", headers=_auth_header(g_data["access_token"]))
        assert notifs.status_code == 200
        assert notifs.get_json()["unread_count"] >= 1

        # 3) Returning Google login sends login notification email
        app.config["SENT_TEST_EMAILS"] = []
        g_login = client.post("/api/auth/google", json={"credential": "valid-id-token"})
        assert g_login.status_code == 200
        assert g_login.get_json()["is_new_user"] is False
        assert g_login.get_json()["login_email_sent"] is True
        assert any(m["to"] == "google.student@college.edu" and "New Login" in m["subject"] for m in app.config["SENT_TEST_EMAILS"])

        # 4) Unverified Google email is rejected with 403
        monkeypatch.setattr(
            auth_routes,
            "_verify_google_id_token",
            lambda _cred, _cid: {
                "iss": "https://accounts.google.com",
                "email": "unverified@college.edu",
                "email_verified": False,
                "name": "No Verify",
            },
        )
        bad_g = client.post("/api/auth/google", json={"credential": "unverified-token"})
        assert bad_g.status_code == 403

        # 5) DEFAULT_COORDINATOR_EMAIL routes unmapped club categories (e.g. Photography) cleanly
        app.config["DEFAULT_COORDINATOR_EMAIL"] = "default.coord@college.edu"
        from app.cli import seed_catalog_data
        from app.models import Club, ClubPosition

        with app.app_context():
            seed_catalog_data()
            photo_club = Club.query.filter_by(category="Photography").first()
            assert photo_club is not None
            pos = ClubPosition.query.filter_by(club_id=photo_club.id).first()
            assert pos is not None
            pos_id = pos.id

        app.config["SENT_TEST_EMAILS"] = []
        apply_res = client.post(
            "/api/applications",
            headers=_auth_header(g_data["access_token"]),
            json={
                "position_id": pos_id,
                "short_introduction": "I love street photography and campus coverage.",
            },
        )
        assert apply_res.status_code == 201
        a_json = apply_res.get_json()
        assert a_json["leader_email"] == "default.coord@college.edu"
        assert a_json["leader_email_sent"] is True
        assert a_json["student_email_sent"] is True
        assert a_json["routing_group"] == "default_coordinator"
        rcpts = {m["to"] for m in app.config["SENT_TEST_EMAILS"]}
        assert "default.coord@college.edu" in rcpts
        assert "google.student@college.edu" in rcpts
    finally:
        app.config["GOOGLE_CLIENT_ID"] = orig_gid
        app.config["DEFAULT_COORDINATOR_EMAIL"] = orig_default_coord


def test_ai_match_natural_interests_dancing_music_sports_and_unrelated_low_scores(app, client):
    from app.cli import seed_catalog_data

    with app.app_context():
        seed_catalog_data()

    # Pure interest in "dancing" (no formal skills entered yet) -> Dance club should be #1 with >= 85% match
    # and unrelated clubs (Coding / Robotics / AI) should be low (<= 25%)!
    dance_res = client.post(
        "/api/recommendations/match",
        json={
            "technical_skills": [],
            "non_technical_skills": [],
            "interests": ["dancing"],
            "hobbies": [],
            "preferred_activities": [],
            "weekly_availability_hours": 5,
            "save_history": False,
        },
    )
    assert dance_res.status_code == 200
    dance_recs = dance_res.get_json()["recommendations"]
    top = dance_recs[0]
    assert top["club"]["category"] == "Dance", f"Expected Dance #1, got {top['club']['name']} ({top['match_percentage']}%)"
    assert top["match_percentage"] >= 85, f"Expected >= 85% for dancing interest, got {top['match_percentage']}%"
    coding_rec = next(r for r in dance_recs if r["club"]["category"] == "Coding")
    assert coding_rec["match_percentage"] <= 25, f"Expected unrelated Coding <= 25%, got {coding_rec['match_percentage']}%"

    # Adding "Dancing" skill too pushes Dance club to >= 95%
    dance_skill_res = client.post(
        "/api/recommendations/match",
        json={
            "technical_skills": [],
            "non_technical_skills": ["Dancing", "Team Coordination"],
            "interests": ["dancing"],
            "weekly_availability_hours": 5,
            "save_history": False,
        },
    )
    ds_top = dance_skill_res.get_json()["recommendations"][0]
    assert ds_top["club"]["category"] == "Dance"
    assert ds_top["match_percentage"] >= 95

    # Pure interest in "singing" -> Music club #1 with >= 85% and Coding <= 25%
    music_res = client.post(
        "/api/recommendations/match",
        json={
            "technical_skills": [],
            "interests": ["singing"],
            "weekly_availability_hours": 4,
            "save_history": False,
        },
    )
    m_recs = music_res.get_json()["recommendations"]
    assert m_recs[0]["club"]["category"] == "Music"
    assert m_recs[0]["match_percentage"] >= 85
    assert next(r for r in m_recs if r["club"]["category"] == "Coding")["match_percentage"] <= 25

    # Pure interest in "cricket" -> Sports club #1 with >= 85% and Dance <= 25%
    sports_res = client.post(
        "/api/recommendations/match",
        json={
            "technical_skills": [],
            "interests": ["cricket"],
            "weekly_availability_hours": 5,
            "save_history": False,
        },
    )
    sp_recs = sports_res.get_json()["recommendations"]
    assert sp_recs[0]["club"]["category"] == "Sports"
    assert sp_recs[0]["match_percentage"] >= 85
    assert next(r for r in sp_recs if r["club"]["category"] == "Dance")["match_percentage"] <= 25

    # Unknown nonsense skill/interest should score low (no hallucinated boost)
    noise_res = client.post(
        "/api/recommendations/match",
        json={
            "technical_skills": ["xyznonsense99"],
            "interests": ["qwertyunknown"],
            "weekly_availability_hours": 4,
            "save_history": False,
        },
    )
    assert max(r["match_percentage"] for r in noise_res.get_json()["recommendations"]) <= 25


def test_seed_catalog_rolls_forward_expired_builtin_deadlines(app):
    from app.cli import seed_catalog_data
    from app.extensions import db
    from app.models import Club, ClubPosition, Opportunity

    past = date.today() - timedelta(days=5)
    with app.app_context():
        seed_catalog_data()
        club = Club.query.filter_by(category="Dance").first()
        pos = ClubPosition.query.filter_by(club_id=club.id).first()
        opp = Opportunity.query.filter_by(title="National Full-Stack & Cloud Engineering Hackathon").first()
        assert club and pos and opp

        club.application_deadline = past
        pos.application_deadline = past
        opp.registration_deadline = past
        opp.start_date = past
        opp.end_date = past
        db.session.commit()

        seed_catalog_data()
        db.session.refresh(club)
        db.session.refresh(pos)
        db.session.refresh(opp)
        assert club.application_deadline > date.today()
        assert pos.application_deadline > date.today()
        assert opp.registration_deadline > date.today()
