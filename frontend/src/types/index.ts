export type UserRole = 'student' | 'club_head' | 'admin';
export type ProficiencyLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export interface Skill {
  id: number;
  name: string;
  slug: string;
  category: string;
  description?: string | null;
}

export interface StudentSkill {
  id: number;
  student_profile_id: number;
  skill_id: number;
  skill_name: string;
  skill_category: string;
  proficiency: ProficiencyLevel;
  years_experience: number;
}

export interface Certificate {
  id: number;
  student_profile_id: number;
  student_name?: string;
  student_email?: string;
  skill_id?: number | null;
  related_skill: string;
  title: string;
  issuing_organization: string;
  issue_date: string;
  original_filename: string;
  mime_type: string;
  file_size_bytes: number;
  download_url: string;
  verification_status: 'Pending' | 'Verified' | 'Rejected';
  review_notes?: string | null;
  reviewed_at?: string | null;
  created_at: string;
}

export interface AvailabilitySlot {
  id?: number;
  day_of_week: string;
  start_time: string;
  end_time: string;
  hours_per_week: number;
  preferred_mode: string;
}

export interface ProjectItem {
  title: string;
  description: string;
  link?: string;
  tech_stack?: string[];
}

export interface StudentProfile {
  id: number;
  user_id: number;
  full_name: string;
  email: string;
  phone?: string | null;
  college?: string | null;
  department?: string | null;
  academic_year?: string | null;
  bio?: string | null;
  profile_picture_url?: string | null;
  interests: string[];
  non_technical_skills?: string[];
  hobbies?: string[];
  career_goals?: string | null;
  preferred_activities?: string[];
  experience_level?: string;
  privacy_settings?: {
    show_email: boolean;
    show_phone: boolean;
    show_projects: boolean;
    show_skills: boolean;
    open_to_teams: boolean;
  };
  previous_experience?: string | null;
  projects: ProjectItem[];
  github_url?: string | null;
  portfolio_url?: string | null;
  preferred_categories: string[];
  weekly_availability_hours: number;
  completion_percentage: number;
  skills?: StudentSkill[];
  certificates?: Certificate[];
  availability_slots?: AvailabilitySlot[];
}

export interface User {
  id: number;
  email: string;
  role: UserRole;
  full_name: string;
  is_active: boolean;
  created_at?: string;
  student_profile?: StudentProfile;
  club_head_profile?: {
    id: number;
    user_id: number;
    phone?: string;
    department?: string;
    designation?: string;
    bio?: string;
  };
  assigned_clubs?: Club[];
}

export interface ClubRequirement {
  id: number;
  club_id: number;
  skill_id: number;
  skill_name: string;
  skill_category: string;
  required_proficiency: ProficiencyLevel;
  weight_importance: number;
  is_mandatory: boolean;
  learning_resources: string[];
}

export interface ClubPosition {
  id: number;
  club_id: number;
  club_name?: string;
  club_category?: string;
  title: string;
  description: string;
  required_skills: string[];
  min_proficiency: ProficiencyLevel;
  total_slots: number;
  filled_slots: number;
  remaining_slots: number;
  application_deadline?: string | null;
  status: 'Open' | 'Closed' | 'Filled';
  experience_level: string;
}

export interface Club {
  id: number;
  name: string;
  slug: string;
  logo_url?: string | null;
  category: string;
  description: string;
  activities: string[];
  interests: string[];
  club_head_id?: number | null;
  club_head_name?: string | null;
  club_head_email?: string | null;
  leader_name?: string | null;
  leader_email?: string | null;
  department_eligibility: string[];
  academic_eligibility: string[];
  meeting_schedule?: string | null;
  expected_hours_per_week: number;
  application_deadline?: string | null;
  status: 'Open' | 'Closed' | 'Filled';
  approval_status: 'Pending' | 'Approved' | 'Rejected';
  is_beginner_friendly: boolean;
  experience_level: string;
  open_positions_count: number;
  skills_required: ClubRequirement[];
  positions?: ClubPosition[];
}

export interface RecommendationItem {
  club_id: number;
  club: Club;
  total_score: number;
  match_percentage: number;
  breakdown: {
    skill_score: number;
    interest_score: number;
    experience_score: number;
    participation_score: number;
    availability_score: number;
  };
  matching_skills: Array<{
    skill_id: number;
    skill_name: string;
    student_proficiency: ProficiencyLevel;
    required_proficiency: ProficiencyLevel;
    meets_requirement: boolean;
  }>;
  missing_skills: Array<{
    skill_id: number;
    skill_name: string;
    required_proficiency: ProficiencyLevel;
    is_mandatory: boolean;
    learning_resources: string[];
  }>;
  matching_interests: string[];
  is_eligible: boolean;
  eligibility_reason: string;
  explanation: string;
}

export interface Opportunity {
  id: number;
  title: string;
  description: string;
  organizer: string;
  category: string;
  registration_link?: string | null;
  start_date: string;
  end_date: string;
  registration_deadline: string;
  eligibility: string;
  required_skills: string[];
  mode: 'Online' | 'Offline' | 'Hybrid';
  location?: string | null;
  is_approved: boolean;
  is_expired: boolean;
  is_saved: boolean;
  has_applied?: boolean;
  application_status?: string | null;
  coordinator_email?: string | null;
  match_score?: number;
  matched_reasons?: string[];
}

export interface OpportunityApplicationItem {
  id: number;
  student_profile_id: number;
  opportunity_id: number;
  opportunity_title?: string | null;
  opportunity_category?: string | null;
  opportunity_organizer?: string | null;
  opportunity_mode?: string | null;
  opportunity_location?: string | null;
  registration_deadline?: string | null;
  status: 'Applied' | 'Under Review' | 'Accepted' | 'Rejected';
  notes?: string | null;
  coordinator_email?: string | null;
  routing_group?: string | null;
  coordinator_email_sent: boolean;
  coordinator_email_status?: string | null;
  student_email_sent: boolean;
  student_email_status?: string | null;
  applied_at: string;
  updated_at: string;
}

export interface AchievementBadge {
  badge_key: string;
  title: string;
  description: string;
  requirement: string;
  icon: string;
  earned: boolean;
  earned_at?: string | null;
  verification_source?: string | null;
}

export interface RecommendationHistoryItem {
  id: number;
  student_profile_id: number;
  profile_snapshot: Record<string, unknown>;
  top_recommendations: Array<{
    club_id: number;
    club_name: string;
    category: string;
    match_percentage: number;
    explanation: string;
  }>;
  created_at: string;
}

export interface PeerStudent {
  user_id: number;
  student_profile_id: number | null;
  full_name: string;
  email?: string | null;
  college?: string | null;
  department?: string | null;
  academic_year?: string | null;
  bio?: string | null;
  experience_level?: string;
  career_goals?: string | null;
  github_url?: string | null;
  portfolio_url?: string | null;
  skills: Array<{
    skill_name: string;
    category: string;
    proficiency: string;
  }>;
  non_technical_skills: string[];
  interests: string[];
  projects: ProjectItem[];
  open_to_teams: boolean;
  connection_status?: string | null;
  connection_id?: number | null;
  complementary_skills?: string[];
  shared_interests?: string[];
  team_synergy_score?: number;
  synergy_reason?: string;
}

export interface SkillGapReport {
  club_id: number;
  club_name: string;
  club_category: string;
  readiness_percentage: number;
  available_skills: Array<{
    skill_id: number;
    skill_name: string;
    student_proficiency: ProficiencyLevel;
    required_proficiency: ProficiencyLevel;
    meets_requirement: boolean;
    learning_resources: string[];
  }>;
  proficiency_gaps: Array<{
    skill_id: number;
    skill_name: string;
    student_proficiency: ProficiencyLevel;
    required_proficiency: ProficiencyLevel;
    learning_resources: string[];
  }>;
  missing_skills: Array<{
    skill_id: number;
    skill_name: string;
    required_proficiency: ProficiencyLevel;
    is_mandatory: boolean;
    learning_resources: string[];
  }>;
  suggested_workshops: Opportunity[];
  relevant_competitions: Opportunity[];
  recommended_opportunities: Opportunity[];
  position_gaps: Array<{
    position_id: number;
    position_title: string;
    status: string;
    min_proficiency: string;
    available: string[];
    missing: string[];
  }>;
}

export interface ApplicationReview {
  id: number;
  application_id: number;
  reviewer_id: number;
  reviewer_name?: string;
  decision: string;
  internal_comments?: string | null;
  rating?: number | null;
  created_at: string;
}

export interface ApplicationItem {
  id: number;
  student_profile_id: number;
  club_id: number;
  club_name: string;
  club_category: string;
  position_id: number;
  position_title: string;
  short_introduction: string;
  relevant_skills: string[];
  portfolio_link?: string | null;
  certificate_ids: number[];
  status: 'Pending' | 'Under Review' | 'Shortlisted' | 'Selected' | 'Rejected' | 'Withdrawn';
  applied_at: string;
  updated_at: string;
  student?: StudentProfile;
  reviews?: ApplicationReview[];
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  type: string;
  related_entity_type?: string | null;
  related_entity_id?: number | null;
  is_read: boolean;
  created_at: string;
}

export interface ReportItem {
  id: number;
  reporter_id: number;
  reporter_name?: string;
  reporter_role?: string;
  report_type: string;
  subject: string;
  description: string;
  status: 'Open' | 'In Review' | 'Resolved' | 'Dismissed';
  resolution_notes?: string | null;
  created_at: string;
}
