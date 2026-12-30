import os
from datetime import date, timedelta
import click
from flask.cli import with_appcontext
from app.extensions import db
from app.models import (
    Club,
    ClubHeadProfile,
    ClubPosition,
    ClubRequirement,
    Opportunity,
    Skill,
    User,
)
from app.utils.validators import normalize_email, slugify


DEFAULT_SKILLS = [
    ("Python", "Technical"),
    ("JavaScript", "Technical"),
    ("TypeScript", "Technical"),
    ("React", "Technical"),
    ("SQL", "Technical"),
    ("Git", "Technical"),
    ("Machine Learning", "AI & Data"),
    ("Deep Learning", "AI & Data"),
    ("Data Analysis", "AI & Data"),
    ("Robotics", "Hardware"),
    ("Arduino & Embedded", "Hardware"),
    ("ROS", "Hardware"),
    ("UI/UX Design", "Design"),
    ("Design & Crafts", "Design & Craft"),
    ("Architecture", "Architecture & Stage"),
    ("Stage Design", "Architecture & Stage"),
    ("Set & Prop Design", "Architecture & Stage"),
    ("Costume & Stage Styling", "Design & Craft"),
    ("Interior & Spatial Design", "Architecture & Stage"),
    ("3D CAD & Modeling", "Architecture & Stage"),
    ("Event Production", "Leadership"),
    ("Photography", "Creative"),
    ("Video Editing", "Creative"),
    ("Choreography", "Performing Arts"),
    ("Vocal Music", "Performing Arts"),
    ("Theatre & Acting", "Performing Arts"),
    ("Public Speaking", "Communication"),
    ("Creative Writing", "Communication"),
    ("Event Management", "Leadership"),
    ("Product Strategy", "Business"),
    ("Athletics & Endurance", "Sports"),
    ("Team Coordination", "Sports"),
]


DEFAULT_CLUBS = [
    {
        "name": "Coding & Open Source Society",
        "category": "Coding",
        "logo_url": "/images/club_coding_robotics.jpg",
        "description": "Build full-stack web apps, master algorithms, contribute to open source, and ship real campus software products.",
        "activities": ["Weekly Code Jams", "Open Source Sprints", "System Design Talks"],
        "interests": ["Coding", "Web Development", "Open Source", "Algorithms"],
        "department_eligibility": ["All"],
        "academic_eligibility": ["All"],
        "meeting_schedule": "Wednesdays 5:30 PM · Innovation Lab 204",
        "expected_hours_per_week": 4,
        "is_beginner_friendly": True,
        "experience_level": "All",
        "requirements": [
            ("Python", "Intermediate", 1.5, True, ["Python Official Tutorial", "CS50P Problem Sets"]),
            ("Git", "Beginner", 1.0, False, ["Git Branching Interactive Guide"]),
            ("SQL", "Beginner", 1.0, False, ["SQLBolt Interactive Lessons"]),
            ("React", "Beginner", 1.0, False, ["React.dev Learn Guide"]),
        ],
        "positions": [
            ("Full-Stack Developer", "Work on campus web platforms using React and Flask.", ["React", "Python", "SQL"], "Beginner", 4),
            ("Algorithm Mentor", "Host weekly DSA practice circles for first-year students.", ["Python", "Git"], "Intermediate", 2),
        ],
    },
    {
        "name": "AI & Machine Learning Collective",
        "category": "AI/ML",
        "logo_url": "/images/event_hackathon_arena.jpg",
        "description": "Explore applied machine learning, computer vision, NLP, and Kaggle research sprints with peer mentors.",
        "activities": ["Paper Reading Circles", "Kaggle Sprints", "ML Model Workshops"],
        "interests": ["Artificial Intelligence", "Machine Learning", "Data Science", "AI/ML"],
        "department_eligibility": ["All"],
        "academic_eligibility": ["All"],
        "meeting_schedule": "Fridays 4:30 PM · AI Studio",
        "expected_hours_per_week": 5,
        "is_beginner_friendly": True,
        "experience_level": "Intermediate",
        "requirements": [
            ("Python", "Intermediate", 1.6, True, ["Fast.ai Practical Deep Learning"]),
            ("Machine Learning", "Beginner", 1.5, True, ["Andrew Ng ML Specialization"]),
            ("Data Analysis", "Beginner", 1.0, False, ["Pandas & NumPy Practice Notebook"]),
            ("SQL", "Beginner", 0.8, False, ["Mode SQL Analytics Track"]),
        ],
        "positions": [
            ("Junior ML Engineer", "Build baseline models and evaluation pipelines.", ["Python", "Machine Learning", "Data Analysis"], "Beginner", 5),
            ("AI Research Associate", "Lead bi-weekly paper implementations.", ["Python", "Deep Learning"], "Intermediate", 2),
        ],
    },
    {
        "name": "Autonomous Robotics Guild",
        "category": "Robotics",
        "logo_url": "/images/club_coding_robotics.jpg",
        "description": "Design autonomous rovers, drone control systems, PCB prototypes, and compete in national robotics challenges.",
        "activities": ["Hardware Lab Builds", "ROS Simulation Drills", "Rover Trials"],
        "interests": ["Robotics", "Embedded Systems", "IoT", "Hardware"],
        "department_eligibility": ["All"],
        "academic_eligibility": ["All"],
        "meeting_schedule": "Saturdays 10:00 AM · Mechatronics Bay",
        "expected_hours_per_week": 6,
        "is_beginner_friendly": True,
        "experience_level": "All",
        "requirements": [
            ("Robotics", "Beginner", 1.5, True, ["MIT Robotics Intro Lectures"]),
            ("Arduino & Embedded", "Beginner", 1.3, False, ["Arduino Project Hub"]),
            ("Python", "Beginner", 1.0, False, ["Automate the Boring Stuff"]),
            ("ROS", "Beginner", 1.0, False, ["ROS2 Humble Tutorials"]),
        ],
        "positions": [
            ("Embedded Systems Builder", "Wire sensors, motor controllers, and telemetry.", ["Arduino & Embedded", "Robotics"], "Beginner", 4),
            ("Autonomy Software Lead", "Implement SLAM and path-planning nodes.", ["Python", "ROS"], "Intermediate", 2),
        ],
    },
    {
        "name": "Rhythm & Contemporary Dance Troupe",
        "category": "Dance",
        "logo_url": "/images/club_dance_stage.jpg",
        "description": "Expressive choreography lab covering hip-hop, contemporary, and classical fusion for inter-college festivals.",
        "activities": ["Evening Rehearsals", "Choreography Workshops", "Stage Showcases"],
        "interests": ["Dance", "Performing Arts", "Choreography", "Arts and Culture"],
        "department_eligibility": ["All"],
        "academic_eligibility": ["All"],
        "meeting_schedule": "Tuesdays & Thursdays 6:00 PM · Cultural Studio",
        "expected_hours_per_week": 4,
        "is_beginner_friendly": True,
        "experience_level": "All",
        "requirements": [
            ("Choreography", "Beginner", 1.5, False, ["Campus Rhythm Bootcamp"]),
            ("Team Coordination", "Beginner", 1.0, False, ["Stage Blocking Basics"]),
        ],
        "positions": [
            ("Ensemble Performer", "Perform in annual fest and showcase routines.", ["Choreography"], "Beginner", 8),
        ],
    },
    {
        "name": "Campus Acoustic & Synth Ensemble",
        "category": "Music",
        "logo_url": "/images/club_music_studio.jpg",
        "description": "Collaborate across vocals, acoustic instruments, and live electronic production for campus concerts.",
        "activities": ["Jam Sessions", "Live Mixing Clinics", "Acoustic Nights"],
        "interests": ["Music", "Production", "Vocals", "Arts and Culture"],
        "department_eligibility": ["All"],
        "academic_eligibility": ["All"],
        "meeting_schedule": "Thursdays 5:30 PM · Auditorium Green Room",
        "expected_hours_per_week": 3,
        "is_beginner_friendly": True,
        "experience_level": "All",
        "requirements": [
            ("Vocal Music", "Beginner", 1.4, False, ["Ear Training & Pitch Fundamentals"]),
            ("Team Coordination", "Beginner", 1.0, False, ["Ensemble Rhythm Practice"]),
        ],
        "positions": [
            ("Vocalist / Instrumentalist", "Join live campus acoustic sets.", ["Vocal Music"], "Beginner", 5),
        ],
    },
    {
        "name": "LensCraft Photography & Film Club",
        "category": "Photography",
        "logo_url": "/images/club_photography_arts.jpg",
        "description": "Master street photography, event coverage, color grading, and short documentary filmmaking.",
        "activities": ["Photo Walks", "Lightroom Clinics", "Short Film Sprints"],
        "interests": ["Photography", "Filmmaking", "Visual Arts", "Arts and Culture"],
        "department_eligibility": ["All"],
        "academic_eligibility": ["All"],
        "meeting_schedule": "Sundays 7:30 AM · Campus Quad",
        "expected_hours_per_week": 3,
        "is_beginner_friendly": True,
        "experience_level": "All",
        "requirements": [
            ("Photography", "Beginner", 1.5, True, ["Exposure Triangle Field Guide"]),
            ("Video Editing", "Beginner", 1.0, False, ["DaVinci Resolve Quickstart"]),
        ],
        "positions": [
            ("Campus Photojournalist", "Cover hackathons, cultural fests, and sports meets.", ["Photography", "Video Editing"], "Beginner", 4),
        ],
    },
    {
        "name": "Founders & Entrepreneurship Cell",
        "category": "Entrepreneurship",
        "logo_url": "/images/hero_campus_talent.jpg",
        "description": "Turn campus ideas into validated startups with pitch clinics, product sprints, and founder fireside chats.",
        "activities": ["Pitch Nights", "Customer Discovery", "Venture Case Studies"],
        "interests": ["Entrepreneurship", "Startups", "Product Management", "Business"],
        "department_eligibility": ["All"],
        "academic_eligibility": ["All"],
        "meeting_schedule": "Mondays 5:00 PM · Seminar Hall B",
        "expected_hours_per_week": 4,
        "is_beginner_friendly": True,
        "experience_level": "All",
        "requirements": [
            ("Product Strategy", "Beginner", 1.4, False, ["YC Startup School Modules"]),
            ("Public Speaking", "Beginner", 1.2, False, ["3-Minute Pitch Storytelling"]),
            ("Event Management", "Beginner", 1.0, False, ["Community Summit Playbook"]),
        ],
        "positions": [
            ("Venture Analyst", "Help student teams validate markets and decks.", ["Product Strategy", "Public Speaking"], "Beginner", 4),
        ],
    },
    {
        "name": "Varsity Athletics & Fitness Collective",
        "category": "Sports",
        "logo_url": "/images/hero_campus_talent.jpg",
        "description": "Structured strength conditioning, track sprints, cricket, football, badminton, and inter-university tournament prep.",
        "activities": ["Morning Conditioning", "Intra-College Leagues", "Nutrition Workshops"],
        "interests": ["Sports", "Fitness", "Athletics", "Cricket", "Football", "Badminton", "Volleyball", "Sports and Fitness"],
        "department_eligibility": ["All"],
        "academic_eligibility": ["All"],
        "meeting_schedule": "Tue / Thu / Sat 6:30 AM · Main Track",
        "expected_hours_per_week": 5,
        "is_beginner_friendly": True,
        "experience_level": "All",
        "requirements": [
            ("Athletics & Endurance", "Beginner", 1.5, False, ["5K Conditioning Plan"]),
            ("Team Coordination", "Beginner", 1.2, False, ["Team Tactics & Sportsmanship"]),
        ],
        "positions": [
            ("Squad Athlete", "Train with varsity squads for regional meets.", ["Athletics & Endurance", "Team Coordination"], "Beginner", 10),
        ],
    },
    {
        "name": "Data Science & Analytics Club",
        "category": "Data Science",
        "logo_url": "/images/event_hackathon_arena.jpg",
        "description": "Master Python data pipelines, statistical modeling, SQL analytics, and real-world predictive dashboards.",
        "activities": ["Datathon Sprints", "BI & Visualization Labs", "Data Case Competitions"],
        "interests": ["Data Science", "Python", "Machine Learning", "Artificial Intelligence", "Analytics"],
        "department_eligibility": ["All"],
        "academic_eligibility": ["All"],
        "meeting_schedule": "Thursdays 5:00 PM · Analytics Lab 102",
        "expected_hours_per_week": 4,
        "is_beginner_friendly": True,
        "experience_level": "All",
        "requirements": [
            ("Python", "Beginner", 1.5, True, ["Python Data Science Handbook"]),
            ("Data Analysis", "Beginner", 1.5, True, ["Kaggle Pandas & Visualization Track"]),
            ("Machine Learning", "Beginner", 1.2, False, ["Scikit-Learn User Guide"]),
            ("SQL", "Beginner", 1.0, False, ["Mode SQL Analytics Track"]),
        ],
        "positions": [
            ("Data Analyst Fellow", "Analyze campus datasets and build interactive dashboards.", ["Python", "Data Analysis", "SQL"], "Beginner", 5),
            ("ML Analytics Lead", "Mentor teams for national datathons.", ["Python", "Machine Learning"], "Intermediate", 2),
        ],
    },
]


def seed_catalog_data() -> tuple[int, int, int]:
    """Idempotently seed standard campus skills, clubs, positions, and out-of-college opportunities."""
    existing_skills = {s.name.lower(): s for s in Skill.query.all()}
    skill_map: dict[str, Skill] = {}
    for s_name, s_cat in DEFAULT_SKILLS:
        skill = existing_skills.get(s_name.lower())
        if not skill:
            skill = Skill(name=s_name, slug=slugify(s_name), category=s_cat)
            db.session.add(skill)
            db.session.flush()
            existing_skills[s_name.lower()] = skill
        skill_map[s_name] = skill

    today = date.today()
    existing_clubs = {c.name.lower(): c for c in Club.query.all()}
    created_clubs = 0
    for club_def in DEFAULT_CLUBS:
        club = existing_clubs.get(club_def["name"].lower())
        if club:
            if not club.logo_url and club_def.get("logo_url"):
                club.logo_url = club_def["logo_url"]
            # Keep built-in seeded clubs & open positions from silently expiring after 30-45 days
            if club.application_deadline and club.application_deadline < today:
                club.application_deadline = today + timedelta(days=45)
            for pos in club.positions or []:
                if pos.status == "Open" and pos.application_deadline and pos.application_deadline < today:
                    pos.application_deadline = today + timedelta(days=30)
        else:
            club = Club(
                name=club_def["name"],
                slug=slugify(club_def["name"]),
                logo_url=club_def.get("logo_url"),
                category=club_def["category"],
                description=club_def["description"],
                activities=club_def["activities"],
                interests=club_def["interests"],
                department_eligibility=club_def["department_eligibility"],
                academic_eligibility=club_def["academic_eligibility"],
                meeting_schedule=club_def["meeting_schedule"],
                expected_hours_per_week=club_def["expected_hours_per_week"],
                application_deadline=date.today() + timedelta(days=45),
                status="Open",
                approval_status="Approved",
                is_beginner_friendly=club_def["is_beginner_friendly"],
                experience_level=club_def["experience_level"],
            )
            db.session.add(club)
            db.session.flush()
            existing_clubs[club.name.lower()] = club
            created_clubs += 1

            for req_name, prof, weight, mandatory, resources in club_def["requirements"]:
                sk = skill_map.get(req_name)
                if sk:
                    db.session.add(
                        ClubRequirement(
                            club_id=club.id,
                            skill_id=sk.id,
                            required_proficiency=prof,
                            weight_importance=weight,
                            is_mandatory=mandatory,
                            learning_resources=resources,
                        )
                    )

            for p_title, p_desc, p_skills, p_min, p_slots in club_def["positions"]:
                db.session.add(
                    ClubPosition(
                        club_id=club.id,
                        title=p_title,
                        description=p_desc,
                        required_skills=p_skills,
                        min_proficiency=p_min,
                        total_slots=p_slots,
                        filled_slots=0,
                        application_deadline=date.today() + timedelta(days=30),
                        status="Open",
                        experience_level=p_min,
                    )
                )

    old_internal_titles = [
        "Campus Full-Stack Buildathon",
        "Applied ML & Data Study Jam",
        "Inter-Department Athletics & Sports Coaching Camp",
        "Autonomous Rover & Sensor Integration Clinic",
        "Annual Cultural Dance & Music Auditions",
        "Campus Startup Pitch & Product Challenge",
    ]
    Opportunity.query.filter(Opportunity.title.in_(old_internal_titles)).delete(
        synchronize_session=False
    )

    default_opportunities = [
        {
            "title": "National Stage, Set & Craft Design Exhibition",
            "organizer": "National Council of Spatial & Performing Arts",
            "category": "Architecture & Stage Design",
            "eligibility": "Architecture, Design, Crafts & Performing Arts students",
            "description": "Out-of-college career showcase for architecture and craft students to design modular stages, backdrops, props, and spatial layouts for professional dance troupes and cultural festivals.",
            "required_skills": ["Architecture", "Design & Crafts", "Stage Design", "Set & Prop Design"],
            "mode": "Offline",
            "location": "City Design & Convention Center, Hall 3",
            "days_until": 16,
        },
        {
            "title": "Inter-University Performing Arts Production & Costume Craft Residency",
            "organizer": "Metro Cultural & Arts Foundation",
            "category": "Crafts & Design",
            "eligibility": "All design, architecture, crafts, and choreography students",
            "description": "Paid weekend residency pairing craft & architecture designers with regional dancers and theatre directors to build stage crafts, lighting rigs, and costume props.",
            "required_skills": ["Design & Crafts", "Costume & Stage Styling", "Choreography", "Event Production"],
            "mode": "Offline",
            "location": "Regional Arts & Theatre Complex",
            "days_until": 20,
        },
        {
            "title": "National Full-Stack & Cloud Engineering Hackathon",
            "organizer": "India Open Tech Alliance",
            "category": "Hackathons",
            "eligibility": "All undergraduate & postgraduate students",
            "description": "External inter-college career hackathon with industry mentors, software engineering internship interviews, and cloud architecture challenges.",
            "required_skills": ["Python", "React", "SQL", "Git"],
            "mode": "Hybrid",
            "location": "City Tech Park & Online",
            "days_until": 18,
        },
        {
            "title": "Applied AI & Data Science Industry Internship Track",
            "organizer": "DataForge Labs (External Career Program)",
            "category": "Internships",
            "eligibility": "Students with Python, ML, or Data Analysis skills",
            "description": "Remote and hybrid industry internship mentorship building production machine learning pipelines, data dashboards, and portfolio case studies.",
            "required_skills": ["Python", "Machine Learning", "Data Analysis", "SQL"],
            "mode": "Online",
            "location": "Remote (External Industry Track)",
            "days_until": 14,
        },
        {
            "title": "Regional Autonomous Robotics & Mechatronics Expo",
            "organizer": "National Robotics & Hardware Forum",
            "category": "Technical events",
            "eligibility": "Engineering, Robotics, Architecture & Hardware students",
            "description": "Out-of-college robotics & fabrication expo featuring autonomous rovers, embedded telemetry, and 3D CAD prototyping tracks.",
            "required_skills": ["Robotics", "Arduino & Embedded", "ROS", "3D CAD & Modeling"],
            "mode": "Offline",
            "location": "State Engineering Expo Grounds",
            "days_until": 22,
        },
        {
            "title": "State Inter-University Cultural Dance & Stage Championship",
            "organizer": "State Youth & Cultural Federation",
            "category": "Cultural events",
            "eligibility": "Dancers, Choreographers, Musicians & Stage Designers",
            "description": "Inter-university performing arts championship outside campus featuring awards for choreography, live music, stage design, and craft production.",
            "required_skills": ["Choreography", "Vocal Music", "Stage Design", "Team Coordination"],
            "mode": "Offline",
            "location": "City Cultural Auditorium",
            "days_until": 19,
        },
        {
            "title": "State Athletics, Track & Sports Coaching Open Meet",
            "organizer": "State Amateur Sports Association",
            "category": "Sports events",
            "eligibility": "All college athletes and fitness enthusiasts",
            "description": "External district & state athletic trials, coaching clinics, and inter-college sports recruitment meet.",
            "required_skills": ["Athletics & Endurance", "Team Coordination"],
            "mode": "Offline",
            "location": "Municipal Olympic Stadium",
            "days_until": 12,
        },
        {
            "title": "Regional Student Founders & Startup Career Summit",
            "organizer": "VentureBridge Network",
            "category": "Entrepreneurship competitions",
            "eligibility": "All college students & aspiring founders",
            "description": "External startup pitch summit connecting student builders, designers, and engineers with external incubators and seed mentors.",
            "required_skills": ["Product Strategy", "Public Speaking", "UI/UX Design"],
            "mode": "Hybrid",
            "location": "Downtown Innovation Hub & Online",
            "days_until": 24,
        },
        {
            "title": "National Collegiate Coding & Algorithm Cup",
            "organizer": "CodeSphere Collegiate League",
            "category": "Coding competitions",
            "eligibility": "All college students with programming interest",
            "description": "Competitive programming, full-stack debugging, and data structures challenge with internship fast-tracks.",
            "required_skills": ["Python", "JavaScript", "SQL"],
            "mode": "Online",
            "location": "Online Judge & Live Leaderboard",
            "days_until": 10,
        },
        {
            "title": "Inter-University Cricket, Football & Badminton Trophy",
            "organizer": "Regional Collegiate Sports Council",
            "category": "Sports competitions",
            "eligibility": "All college sports squads and student athletes",
            "description": "Multi-discipline inter-college tournament covering Cricket, Football, Badminton, Basketball, Volleyball, and Track.",
            "required_skills": ["Athletics & Endurance", "Team Coordination"],
            "mode": "Offline",
            "location": "University Sports Complex",
            "days_until": 15,
        },
        {
            "title": "Generative AI & Production Web Engineering Workshop",
            "organizer": "OpenDev Mentors Guild",
            "category": "Workshops",
            "eligibility": "Beginners & intermediate builders across all years",
            "description": "Hands-on weekend workshop building full-stack React + Flask AI workflows and deploying to cloud.",
            "required_skills": ["Python", "React", "Machine Learning"],
            "mode": "Hybrid",
            "location": "Innovation Auditorium & Live Stream",
            "days_until": 7,
        },
        {
            "title": "Campus-to-Career Engineering & Product Accelerator",
            "organizer": "TechTalent Career Collective",
            "category": "Career development programmes",
            "eligibility": "2nd, 3rd & 4th Year students across departments",
            "description": "Portfolio reviews, mock technical interviews, resume clinics, and career readiness mentorship.",
            "required_skills": ["Public Speaking", "Git", "Python"],
            "mode": "Online",
            "location": "Virtual Career Studio",
            "days_until": 13,
        },
    ]

    existing_opps = {o.title.lower(): o for o in Opportunity.query.all()}
    created_opps = 0
    for opp_def in default_opportunities:
        existing_opp = existing_opps.get(opp_def["title"].lower())
        if existing_opp:
            # Roll forward expired built-in catalog opportunities so Upcoming Events never drops to 0
            if existing_opp.registration_deadline and existing_opp.registration_deadline < today:
                start_d = today + timedelta(days=opp_def["days_until"])
                existing_opp.start_date = start_d
                existing_opp.end_date = start_d + timedelta(days=1)
                existing_opp.registration_deadline = start_d - timedelta(days=2)
        else:
            start_d = today + timedelta(days=opp_def["days_until"])
            db.session.add(
                Opportunity(
                    title=opp_def["title"],
                    description=opp_def["description"],
                    organizer=opp_def["organizer"],
                    category=opp_def["category"],
                    start_date=start_d,
                    end_date=start_d + timedelta(days=1),
                    registration_deadline=start_d - timedelta(days=2),
                    eligibility=opp_def.get("eligibility", "All college students"),
                    required_skills=opp_def["required_skills"],
                    mode=opp_def["mode"],
                    location=opp_def["location"],
                    is_approved=True,
                )
            )
            created_opps += 1

    db.session.commit()
    return len(skill_map), created_clubs, created_opps


def register_cli_commands(app):
    @app.cli.command("provision-admin")
    @click.option("--email", default=None, help="Admin email address")
    @click.option("--password", default=None, help="Admin password (min 8 chars)")
    @click.option("--name", default=None, help="Admin full name")
    @with_appcontext
    def provision_admin(email, password, name):
        """Securely provision or update an Admin account via CLI."""
        raw_email = email or os.getenv("ADMIN_EMAIL") or click.prompt("Admin email")
        norm_email, err = normalize_email(raw_email)
        if err:
            raise click.ClickException(f"Invalid email: {err}")

        raw_pw = password or os.getenv("ADMIN_PASSWORD") or click.prompt(
            "Admin password", hide_input=True, confirmation_prompt=True
        )
        if len(raw_pw) < 8:
            raise click.ClickException("Password must be at least 8 characters.")

        full_name = name or os.getenv("ADMIN_FULL_NAME") or "Platform Administrator"

        user = User.query.filter_by(email=norm_email).first()
        if user:
            user.role = "admin"
            user.full_name = full_name
            user.is_active = True
            user.set_password(raw_pw)
            action = "updated"
        else:
            user = User(email=norm_email, full_name=full_name, role="admin", is_active=True)
            user.set_password(raw_pw)
            db.session.add(user)
            action = "created"

        db.session.commit()
        click.echo(f"Admin account {action}: {norm_email}")

    @app.cli.command("seed-catalog")
    @with_appcontext
    def seed_catalog():
        """Idempotently seed standard campus skills, clubs, and open positions."""
        skills_count, created_clubs, created_opps = seed_catalog_data()
        click.echo(
            f"Catalog seeded: {skills_count} skills verified, {created_clubs} clubs added, {created_opps} opportunities added."
        )
