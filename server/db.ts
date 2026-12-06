import Database from 'better-sqlite3';
import path from 'node:path';

const dbPath = path.resolve(process.cwd(), 'peerbridge.db');
export const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS colleges (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      short_name TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      state TEXT NOT NULL DEFAULT '',
      verified INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('junior', 'senior')),
      is_coordinator INTEGER NOT NULL DEFAULT 0,
      is_moderator INTEGER NOT NULL DEFAULT 0,
      verification_status TEXT NOT NULL DEFAULT 'unverified' CHECK(verification_status IN ('unverified', 'pending', 'verified')),
      verification_note TEXT NOT NULL DEFAULT '',
      college_id TEXT REFERENCES colleges(id) ON DELETE SET NULL,
      college_name TEXT NOT NULL DEFAULT '',
      department TEXT NOT NULL DEFAULT '',
      academic_year TEXT NOT NULL DEFAULT '',
      semester TEXT NOT NULL DEFAULT '',
      skills_json TEXT NOT NULL DEFAULT '[]',
      bio TEXT NOT NULL DEFAULT '',
      reward_points INTEGER NOT NULL DEFAULT 0,
      thank_you_count INTEGER NOT NULL DEFAULT 0,
      badges_json TEXT NOT NULL DEFAULT '[]',
      profile_visibility TEXT NOT NULL DEFAULT 'all_colleges' CHECK(profile_visibility IN ('all_colleges', 'my_college', 'connections_only')),
      allow_cross_college_dm INTEGER NOT NULL DEFAULT 1,
      show_academic_details INTEGER NOT NULL DEFAULT 1,
      show_portfolio INTEGER NOT NULL DEFAULT 1,
      onboarding_completed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reset_code TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS portfolios (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK(type IN ('project', 'internship')),
      title TEXT NOT NULL,
      organization TEXT NOT NULL DEFAULT '',
      duration TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL,
      skills_json TEXT NOT NULL DEFAULT '[]',
      link TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS connections (
      id TEXT PRIMARY KEY,
      requester_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK(status IN ('pending', 'accepted', 'rejected')),
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(requester_id, recipient_id)
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      read_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS mentor_slots (
      id TEXT PRIMARY KEY,
      senior_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      college_id TEXT,
      day_label TEXT NOT NULL,
      time_window TEXT NOT NULL,
      topic TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT 'Online',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS mentorship_bookings (
      id TEXT PRIMARY KEY,
      slot_id TEXT REFERENCES mentor_slots(id) ON DELETE SET NULL,
      senior_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      junior_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      topic TEXT NOT NULL,
      scheduled_for TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'confirmed', 'completed', 'cancelled')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS doubts (
      id TEXT PRIMARY KEY,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      college_id TEXT,
      subject TEXT NOT NULL,
      semester TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      skills_json TEXT NOT NULL DEFAULT '[]',
      scope TEXT NOT NULL DEFAULT 'all_colleges' CHECK(scope IN ('my_college', 'all_colleges')),
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'answered', 'resolved')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS doubt_answers (
      id TEXT PRIMARY KEY,
      doubt_id TEXT NOT NULL REFERENCES doubts(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      response_minutes INTEGER NOT NULL DEFAULT 0,
      is_accepted INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS saved_answers (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      answer_id TEXT NOT NULL REFERENCES doubt_answers(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      UNIQUE(user_id, answer_id)
    );

    CREATE TABLE IF NOT EXISTS thank_you_rewards (
      id TEXT PRIMARY KEY,
      certificate_code TEXT NOT NULL UNIQUE,
      doubt_id TEXT REFERENCES doubts(id) ON DELETE SET NULL,
      answer_id TEXT REFERENCES doubt_answers(id) ON DELETE SET NULL,
      junior_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      senior_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      badge_type TEXT NOT NULL CHECK(badge_type IN ('Helpful Senior', 'Quick Responder', 'Doubt Solver', 'Concept Clarifier')),
      points_awarded INTEGER NOT NULL,
      speed_bonus INTEGER NOT NULL DEFAULT 0,
      include_certificate INTEGER NOT NULL DEFAULT 1,
      thank_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS study_tips (
      id TEXT PRIMARY KEY,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      college_id TEXT,
      subject TEXT NOT NULL,
      semester TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      helpful_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS study_tip_votes (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      tip_id TEXT NOT NULL REFERENCES study_tips(id) ON DELETE CASCADE,
      PRIMARY KEY (user_id, tip_id)
    );

    CREATE TABLE IF NOT EXISTS skill_swaps (
      id TEXT PRIMARY KEY,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      college_id TEXT,
      offer_skill TEXT NOT NULL,
      want_skill TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'matched', 'closed')),
      matched_with_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      organizer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      college_id TEXT REFERENCES colleges(id) ON DELETE SET NULL,
      college_name TEXT NOT NULL DEFAULT '',
      scope TEXT NOT NULL CHECK(scope IN ('college', 'inter-college')),
      category TEXT NOT NULL CHECK(category IN ('Technical', 'Cultural', 'Sports', 'Academic', 'Hackathon', 'Workshop', 'Seminar')),
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      start_at TEXT NOT NULL,
      end_at TEXT NOT NULL,
      venue TEXT NOT NULL,
      club_name TEXT NOT NULL DEFAULT '',
      max_team_size INTEGER NOT NULL DEFAULT 4,
      moderation_status TEXT NOT NULL DEFAULT 'pending' CHECK(moderation_status IN ('pending', 'approved', 'rejected')),
      moderation_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS event_registrations (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reminder_enabled INTEGER NOT NULL DEFAULT 1,
      attended INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      UNIQUE(event_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS event_teams (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      leader_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      team_name TEXT NOT NULL,
      looking_for TEXT NOT NULL,
      max_members INTEGER NOT NULL DEFAULT 4,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS event_team_members (
      id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL REFERENCES event_teams(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      joined_at TEXT NOT NULL,
      UNIQUE(team_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS communities (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('Programming', 'Hackathons', 'Project Collaboration', 'Cultural', 'College', 'Achievements')),
      scope TEXT NOT NULL DEFAULT 'inter-college' CHECK(scope IN ('inter-college', 'college')),
      college_id TEXT REFERENCES colleges(id) ON DELETE SET NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS community_posts (
      id TEXT PRIMARY KEY,
      community_id TEXT NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      post_type TEXT NOT NULL DEFAULT 'discussion' CHECK(post_type IN ('discussion', 'achievement', 'collaboration')),
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      upvotes INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS community_post_votes (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      post_id TEXT NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
      PRIMARY KEY (user_id, post_id)
    );

    CREATE TABLE IF NOT EXISTS community_comments (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS opportunities (
      id TEXT PRIMARY KEY,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      college_id TEXT REFERENCES colleges(id) ON DELETE SET NULL,
      category TEXT NOT NULL CHECK(category IN ('Internship', 'Hackathon', 'Workshop', 'Competition', 'Volunteer', 'Technical Club', 'Project Collaboration')),
      title TEXT NOT NULL,
      organization TEXT NOT NULL,
      scope TEXT NOT NULL DEFAULT 'all_colleges' CHECK(scope IN ('all_colleges', 'my_college')),
      deadline TEXT NOT NULL DEFAULT '',
      apply_url TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL,
      skills_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS opportunity_applications (
      id TEXT PRIMARY KEY,
      opportunity_id TEXT NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'saved' CHECK(status IN ('saved', 'applied')),
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      UNIQUE(opportunity_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS user_blocks (
      id TEXT PRIMARY KEY,
      blocker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      blocked_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      UNIQUE(blocker_id, blocked_id)
    );

    CREATE TABLE IF NOT EXISTS moderation_reports (
      id TEXT PRIMARY KEY,
      reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'reviewed', 'dismissed')),
      resolution_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS verification_requests (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      request_type TEXT NOT NULL CHECK(request_type IN ('college_student', 'club_coordinator')),
      college_id TEXT REFERENCES colleges(id) ON DELETE SET NULL,
      club_or_id_detail TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
      reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );
  `);

  const userColumns = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  const colNames = new Set(userColumns.map((c) => c.name));
  if (!colNames.has('thank_you_count')) {
    db.exec('ALTER TABLE users ADD COLUMN thank_you_count INTEGER NOT NULL DEFAULT 0');
  }
  if (!colNames.has('badges_json')) {
    db.exec("ALTER TABLE users ADD COLUMN badges_json TEXT NOT NULL DEFAULT '[]'");
  }

  seedReferenceCatalogs();
}

function seedReferenceCatalogs(): void {
  const now = new Date().toISOString();

  const collegesCount = db.prepare('SELECT COUNT(*) as count FROM colleges').get() as { count: number };
  if (collegesCount.count === 0) {
    const realColleges = [
      ['col_rvce', 'R.V. College of Engineering', 'RVCE', 'Bengaluru', 'Karnataka'],
      ['col_bmsce', 'BMS College of Engineering', 'BMSCE', 'Bengaluru', 'Karnataka'],
      ['col_msrit', 'M.S. Ramaiah Institute of Technology', 'MSRIT', 'Bengaluru', 'Karnataka'],
      ['col_pesu', 'PES University', 'PESU', 'Bengaluru', 'Karnataka'],
      ['col_nitk', 'National Institute of Technology Karnataka', 'NIT Surathkal', 'Surathkal', 'Karnataka'],
      ['col_nitt', 'National Institute of Technology Tiruchirappalli', 'NIT Trichy', 'Tiruchirappalli', 'Tamil Nadu'],
      ['col_nitw', 'National Institute of Technology Warangal', 'NIT Warangal', 'Warangal', 'Telangana'],
      ['col_iitb', 'Indian Institute of Technology Bombay', 'IIT Bombay', 'Mumbai', 'Maharashtra'],
      ['col_iitd', 'Indian Institute of Technology Delhi', 'IIT Delhi', 'New Delhi', 'Delhi'],
      ['col_iitm', 'Indian Institute of Technology Madras', 'IIT Madras', 'Chennai', 'Tamil Nadu'],
      ['col_bits', 'Birla Institute of Technology and Science, Pilani', 'BITS Pilani', 'Pilani', 'Rajasthan'],
      ['col_vit', 'Vellore Institute of Technology', 'VIT Vellore', 'Vellore', 'Tamil Nadu'],
      ['col_anna', 'College of Engineering, Guindy (Anna University)', 'CEG Anna Univ', 'Chennai', 'Tamil Nadu'],
      ['col_psg', 'PSG College of Technology', 'PSG Tech', 'Coimbatore', 'Tamil Nadu'],
      ['col_coep', 'COEP Technological University', 'COEP Pune', 'Pune', 'Maharashtra'],
      ['col_pict', 'Pune Institute of Computer Technology', 'PICT Pune', 'Pune', 'Maharashtra'],
      ['col_dtu', 'Delhi Technological University', 'DTU', 'New Delhi', 'Delhi'],
      ['col_nsut', 'Netaji Subhas University of Technology', 'NSUT', 'New Delhi', 'Delhi'],
      ['col_iiith', 'International Institute of Information Technology Hyderabad', 'IIIT-H', 'Hyderabad', 'Telangana'],
      ['col_ju', 'Jadavpur University', 'JU', 'Kolkata', 'West Bengal'],
      ['col_mitm', 'Manipal Institute of Technology', 'MIT Manipal', 'Manipal', 'Karnataka'],
      ['col_srm', 'SRM Institute of Science and Technology', 'SRMIST', 'Chennai', 'Tamil Nadu'],
      ['col_thapar', 'Thapar Institute of Engineering and Technology', 'TIET', 'Patiala', 'Punjab'],
      ['col_vnit', 'Visvesvaraya National Institute of Technology', 'VNIT Nagpur', 'Nagpur', 'Maharashtra'],
      ['col_sjce', 'JSS Science and Technology University (SJCE)', 'SJCE Mysuru', 'Mysuru', 'Karnataka'],
    ];

    const insertCollege = db.prepare(
      'INSERT OR IGNORE INTO colleges (id, name, short_name, city, state, verified, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)'
    );
    const tx = db.transaction(() => {
      for (const [id, name, shortName, city, state] of realColleges) {
        insertCollege.run(id, name, shortName, city, state, now);
      }
    });
    tx();
  }

  const demoSeniors = [
    {
      id: 'usr_sen_kiran',
      fullName: 'Kiran Kumar',
      email: 'kiran.kumar.mentor@peerbridge.local',
      collegeId: 'col_rvce',
      collegeName: 'R.V. College of Engineering',
      department: 'ECE',
      academicYear: '3rd Year',
      semester: 'Semester 5',
      skills: ['C Programming', 'VLSI'],
      bio: 'Helping 1st-semester students get comfortable with C pointers, logic building, and VLSI basics.',
      thankYouCount: 14,
      rewardPoints: 350,
    },
    {
      id: 'usr_sen_divya',
      fullName: 'Divya Shree',
      email: 'divya.shree.mentor@peerbridge.local',
      collegeId: 'col_bmsce',
      collegeName: 'BMS College of Engineering',
      department: 'CSE',
      academicYear: '3rd Year',
      semester: 'Semester 5',
      skills: ['Python', 'Data Structures'],
      bio: 'Passionate about Python problem solving, recursion, and clean data structures explanations.',
      thankYouCount: 18,
      rewardPoints: 450,
    },
    {
      id: 'usr_sen_mahesh',
      fullName: 'Mahesh Kumar',
      email: 'mahesh.kumar.mentor@peerbridge.local',
      collegeId: 'col_msrit',
      collegeName: 'M.S. Ramaiah Institute of Technology',
      department: 'CSE',
      academicYear: '4th Year',
      semester: 'Semester 7',
      skills: ['C', 'Java', 'Web Development'],
      bio: 'Final-year CSE senior mentoring juniors in C fundamentals, Java OOP, and full-stack web projects.',
      thankYouCount: 22,
      rewardPoints: 550,
    },
    {
      id: 'usr_sen_chaitra',
      fullName: 'Chaitra M',
      email: 'chaitra.m.mentor@peerbridge.local',
      collegeId: 'col_pesu',
      collegeName: 'PES University',
      department: 'ECE',
      academicYear: '3rd Year',
      semester: 'Semester 5',
      skills: ['Basic Electronics', 'Maths'],
      bio: 'Making Engineering Mathematics, circuit analysis, and Basic Electronics intuitive for freshers.',
      thankYouCount: 11,
      rewardPoints: 275,
    },
    {
      id: 'usr_sen_harish',
      fullName: 'Harish S',
      email: 'harish.s.mentor@peerbridge.local',
      collegeId: 'col_sjce',
      collegeName: 'JSS Science and Technology University (SJCE)',
      department: 'Mechanical',
      academicYear: '4th Year',
      semester: 'Semester 7',
      skills: ['Engineering Drawing', 'Physics'],
      bio: 'Guiding 1st-year students through orthographic projections, CAD, and Engineering Physics.',
      thankYouCount: 9,
      rewardPoints: 225,
    },
    {
      id: 'usr_sen_pooja',
      fullName: 'Pooja K',
      email: 'pooja.k.mentor@peerbridge.local',
      collegeId: 'col_nitk',
      collegeName: 'National Institute of Technology Karnataka',
      department: 'ISE',
      academicYear: '3rd Year',
      semester: 'Semester 5',
      skills: ['C++', 'DBMS'],
      bio: 'Helping peers master C++ STL, SQL queries, and database normalization step by step.',
      thankYouCount: 15,
      rewardPoints: 375,
    },
  ];

  const insertSenior = db.prepare(
    `INSERT OR IGNORE INTO users
     (id, full_name, email, password_hash, role, verification_status, college_id, college_name,
      department, academic_year, semester, skills_json, bio, reward_points, thank_you_count, badges_json,
      onboarding_completed, created_at)
     VALUES (?, ?, ?, ?, 'senior', 'verified', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
  );
  const seniorTx = db.transaction(() => {
    for (const s of demoSeniors) {
      // Non-login mentor account placeholder hash
      const placeholderHash = 'mentor:disabled';
      insertSenior.run(
        s.id,
        s.fullName,
        s.email,
        placeholderHash,
        s.collegeId,
        s.collegeName,
        s.department,
        s.academicYear,
        s.semester,
        JSON.stringify(s.skills),
        s.bio,
        s.rewardPoints,
        s.thankYouCount,
        JSON.stringify(['Helpful Senior']),
        now
      );
    }
  });
  seniorTx();

  const commCount = db.prepare('SELECT COUNT(*) as count FROM communities').get() as { count: number };
  if (commCount.count === 0) {
    const communities = [
      ['comm_prog', 'Programming & Algorithms', 'Programming', 'inter-college', null, 'Cross-college coding discussions, DSA practice, competitive programming, and debugging help.'],
      ['comm_hack', 'Hackathon Builders Network', 'Hackathons', 'inter-college', null, 'Find cross-college hackathon teammates, pitch ideas, and share build logs.'],
      ['comm_proj', 'Open Project Collaboration', 'Project Collaboration', 'inter-college', null, 'Collaborate on hardware, AI, web, and research projects with peers across campuses.'],
      ['comm_cult', 'Campus Cultural & Clubs', 'Cultural', 'inter-college', null, 'Music, drama, debate, photography, and inter-college fest coordination.'],
      ['comm_achv', 'Student Achievements & Milestones', 'Achievements', 'inter-college', null, 'Share hackathon wins, research papers, internship offers, and mentoring milestones.'],
    ];
    const insertComm = db.prepare(
      'INSERT OR IGNORE INTO communities (id, name, category, scope, college_id, description, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    const tx = db.transaction(() => {
      for (const [id, name, category, scope, collegeId, description] of communities) {
        insertComm.run(id, name, category, scope, collegeId, description, now);
      }
    });
    tx();
  }
}
