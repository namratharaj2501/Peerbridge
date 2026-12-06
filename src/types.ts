export type UserRole = 'junior' | 'senior';

export interface College {
  id: string;
  name: string;
  short_name: string;
  city: string;
  state: string;
  verified: number;
}

export interface UserProfile {
  id: string;
  fullName: string;
  email?: string;
  role: UserRole;
  isCoordinator: boolean;
  isModerator: boolean;
  verificationStatus: 'unverified' | 'pending' | 'verified';
  collegeId: string | null;
  collegeName: string;
  department: string;
  academicYear: string;
  semester: string;
  skills: string[];
  bio: string;
  rewardPoints: number;
  thankYouCount?: number;
  badges?: string[];
  profileVisibility: 'all_colleges' | 'my_college' | 'connections_only';
  allowCrossCollegeDm: boolean;
  showAcademicDetails: boolean;
  showPortfolio: boolean;
  onboardingCompleted: boolean;
  createdAt: string;
}

export interface PortfolioItem {
  id: string;
  user_id: string;
  type: 'project' | 'internship';
  title: string;
  organization: string;
  duration: string;
  description: string;
  skills_json: string;
  link: string;
  created_at: string;
}

export interface MentorSlot {
  id: string;
  senior_id: string;
  senior_name?: string;
  college_name?: string;
  department?: string;
  verification_status?: string;
  reward_points?: number;
  day_label: string;
  time_window: string;
  topic: string;
  mode: string;
  is_active: number;
}

export interface StudentCard {
  id: string;
  fullName: string;
  role: UserRole;
  isCoordinator: boolean;
  verificationStatus: 'unverified' | 'pending' | 'verified';
  collegeId: string | null;
  collegeName: string;
  department: string;
  academicYear: string;
  semester: string;
  skills: string[];
  bio: string;
  rewardPoints: number;
  thankYouCount?: number;
  badges?: string[];
  rewardsCount: number;
  certificatesCount: number;
  allowCrossCollegeDm: boolean;
  connectionStatus: 'none' | 'pending_sent' | 'pending_received' | 'accepted' | 'rejected';
  connectionId: string | null;
  mentorSlots: MentorSlot[];
  portfolio: PortfolioItem[];
}

export interface ThankYouReward {
  id: string;
  certificate_code: string;
  doubt_id: string | null;
  answer_id: string | null;
  junior_id: string;
  senior_id: string;
  junior_name: string;
  junior_college?: string;
  senior_name: string;
  senior_college?: string;
  senior_dept?: string;
  doubt_title?: string;
  doubt_subject?: string;
  badge_type: 'Helpful Senior' | 'Quick Responder' | 'Doubt Solver' | 'Concept Clarifier';
  points_awarded: number;
  speed_bonus: number;
  include_certificate: number;
  thank_note: string;
  created_at: string;
}

export interface MatchedSenior {
  id: string;
  fullName: string;
  academicYear: string;
  department: string;
  collegeName: string;
  skills: string[];
  thankYouCount: number;
  badges: string[];
}

export interface DoubtAnswer {
  id: string;
  doubt_id: string;
  author_id: string;
  author_name: string;
  author_role: UserRole;
  author_college: string;
  author_year?: string;
  author_dept?: string;
  author_verified: string;
  author_points: number;
  author_thank_you_count?: number;
  author_badges?: string[];
  body: string;
  response_minutes: number;
  isAccepted: boolean;
  isSaved: boolean;
  reward: ThankYouReward | null;
  created_at: string;
}

export interface DoubtItem {
  id: string;
  author_id: string;
  author_name: string;
  author_role: UserRole;
  author_college: string;
  author_dept: string;
  author_verified: string;
  college_id: string | null;
  subject: string;
  semester: string;
  title: string;
  body: string;
  skills: string[];
  scope: 'my_college' | 'all_colleges';
  status: 'open' | 'answered' | 'resolved';
  created_at: string;
  answers: DoubtAnswer[];
}

export interface CampusEventTeam {
  id: string;
  event_id: string;
  leader_id: string;
  leader_name: string;
  team_name: string;
  looking_for: string;
  max_members: number;
  member_count: number;
  is_member: number;
}

export interface CampusEvent {
  id: string;
  organizer_id: string;
  organizer_name: string;
  organizerIsCoordinator: boolean;
  college_id: string | null;
  college_name: string;
  scope: 'college' | 'inter-college';
  category: 'Technical' | 'Cultural' | 'Sports' | 'Academic' | 'Hackathon' | 'Workshop' | 'Seminar';
  title: string;
  description: string;
  start_at: string;
  end_at: string;
  venue: string;
  club_name: string;
  max_team_size: number;
  moderation_status: 'pending' | 'approved' | 'rejected';
  moderation_note: string;
  registrations_count: number;
  isRegistered: boolean;
  reminderEnabled: boolean;
  attended: boolean;
  teams: CampusEventTeam[];
  created_at: string;
}

export interface CommunityGroup {
  id: string;
  name: string;
  category: string;
  scope: 'inter-college' | 'college';
  college_id: string | null;
  college_name?: string;
  description: string;
  post_count: number;
}

export interface CommunityPost {
  id: string;
  community_id: string;
  author_id: string;
  author_name: string;
  author_role: UserRole;
  author_college: string;
  author_verified: string;
  post_type: 'discussion' | 'achievement' | 'collaboration';
  title: string;
  body: string;
  upvotes: number;
  upvoted: boolean;
  created_at: string;
  comments: Array<{
    id: string;
    author_id: string;
    author_name: string;
    author_role: UserRole;
    author_college: string;
    body: string;
    created_at: string;
  }>;
}

export interface OpportunityItem {
  id: string;
  author_id: string;
  author_name: string;
  author_college: string;
  college_id: string | null;
  category: string;
  title: string;
  organization: string;
  scope: 'all_colleges' | 'my_college';
  deadline: string;
  apply_url: string;
  description: string;
  skills: string[];
  my_status: 'saved' | 'applied' | null;
  created_at: string;
}
