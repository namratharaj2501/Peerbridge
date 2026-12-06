import { Router } from 'express';
import crypto from 'node:crypto';
import { db } from '../db.ts';
import { requireAuth, sanitizeHttpUrl, type AuthenticatedRequest } from '../auth.ts';

export const campusRouter = Router();

function isBlockedBetween(userA: string, userB: string): boolean {
  const row = db
    .prepare(
      `SELECT 1 FROM user_blocks
       WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)
       LIMIT 1`
    )
    .get(userA, userB, userB, userA);
  return Boolean(row);
}

campusRouter.get('/dashboard', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  let mySkills: string[] = [];
  try {
    mySkills = JSON.parse(user.skills_json || '[]').map((s: string) => s.toLowerCase());
  } catch {
    mySkills = [];
  }

  const seniorRows = db
    .prepare(
      `SELECT id, full_name, role, is_coordinator, verification_status, college_id, college_name,
              department, academic_year, skills_json, bio, reward_points, thank_you_count, badges_json
       FROM users
       WHERE id != ? AND role = 'senior'
       ORDER BY thank_you_count DESC, reward_points DESC, created_at DESC LIMIT 40`
    )
    .all(user.id) as Array<Record<string, unknown>>;

  const recommendedSeniors = seniorRows
    .filter((s) => !isBlockedBetween(user.id, String(s.id)))
    .map((s) => {
      let skills: string[] = [];
      let badges: string[] = [];
      try {
        skills = JSON.parse(String(s.skills_json || '[]'));
      } catch {
        skills = [];
      }
      try {
        badges = JSON.parse(String(s.badges_json || '[]'));
      } catch {
        badges = [];
      }
      let score = Number(s.reward_points || 0) * 0.1 + Number(s.thank_you_count || 0) * 0.5;
      if (user.college_id && s.college_id === user.college_id) score += 20;
      if (user.department && s.department === user.department) score += 15;
      const overlap = skills.filter((sk) => mySkills.includes(sk.toLowerCase())).length;
      score += overlap * 10;
      return {
        id: s.id,
        fullName: s.full_name,
        collegeName: s.college_name,
        department: s.department,
        academicYear: s.academic_year,
        verificationStatus: s.verification_status,
        skills,
        badges,
        thankYouCount: Number(s.thank_you_count || 0),
        rewardPoints: Number(s.reward_points || 0),
        score,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  const upcomingEvents = db
    .prepare(
      `SELECT e.*, u.full_name as organizer_name, u.is_coordinator as organizer_is_coordinator,
              EXISTS(SELECT 1 FROM event_registrations er WHERE er.event_id = e.id AND er.user_id = ?) as is_registered,
              (SELECT COUNT(*) FROM event_registrations er WHERE er.event_id = e.id) as registrations_count
       FROM events e
       JOIN users u ON u.id = e.organizer_id
       WHERE e.moderation_status = 'approved'
         AND (e.scope = 'inter-college' OR e.college_id = ?)
       ORDER BY e.start_at ASC LIMIT 5`
    )
    .all(user.id, user.college_id ?? '') as Array<Record<string, unknown>>;

  const pendingConnections = db
    .prepare(
      `SELECT c.id, c.requester_id, c.note, c.created_at, u.full_name as requester_name, u.role as requester_role, u.college_name as requester_college
       FROM connections c
       JOIN users u ON u.id = c.requester_id
       WHERE c.recipient_id = ? AND c.status = 'pending'
       ORDER BY c.created_at DESC LIMIT 10`
    )
    .all(user.id);

  const unreadMessagesCount = (
    db
      .prepare('SELECT COUNT(*) as count FROM messages WHERE recipient_id = ? AND read_at IS NULL')
      .get(user.id) as { count: number }
  ).count;

  const recentMessages = db
    .prepare(
      `SELECT m.*, u.full_name as sender_name, u.college_name as sender_college
       FROM messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.recipient_id = ?
       ORDER BY m.created_at DESC LIMIT 4`
    )
    .all(user.id);

  const mentorshipUpdates = db
    .prepare(
      `SELECT b.*, s.full_name as senior_name, j.full_name as junior_name
       FROM mentorship_bookings b
       JOIN users s ON s.id = b.senior_id
       JOIN users j ON j.id = b.junior_id
       WHERE b.senior_id = ? OR b.junior_id = ?
       ORDER BY b.created_at DESC LIMIT 5`
    )
    .all(user.id, user.id);

  const opportunities = db
    .prepare(
      `SELECT o.*, u.full_name as author_name
       FROM opportunities o
       JOIN users u ON u.id = o.author_id
       WHERE o.scope = 'all_colleges' OR o.college_id = ?
       ORDER BY o.created_at DESC LIMIT 4`
    )
    .all(user.college_id ?? '');

  const certificatesCount = (
    db
      .prepare('SELECT COUNT(*) as count FROM thank_you_rewards WHERE senior_id = ? AND include_certificate = 1')
      .get(user.id) as { count: number }
  ).count;

  const doubtsCount = (
    db.prepare('SELECT COUNT(*) as count FROM doubts WHERE author_id = ?').get(user.id) as { count: number }
  ).count;

  res.json({
    recommendedSeniors,
    upcomingEvents: upcomingEvents.map((e) => ({ ...e, isRegistered: Boolean(e.is_registered) })),
    pendingConnections,
    unreadMessagesCount,
    recentMessages,
    mentorshipUpdates,
    opportunities,
    stats: {
      rewardPoints: user.reward_points,
      certificatesCount,
      doubtsCount,
      pendingRequestsCount: pendingConnections.length,
    },
  });
});

// --- Campus Events Hub ---
campusRouter.get('/events', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const scope = typeof req.query.scope === 'string' ? req.query.scope : 'all';
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const collegeId = typeof req.query.collegeId === 'string' ? req.query.collegeId : '';
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const filterMode = typeof req.query.mode === 'string' ? req.query.mode : 'upcoming';

  const canModerate = Boolean(user.is_moderator || user.is_coordinator);

  const rows = db
    .prepare(
      `SELECT e.*, u.full_name as organizer_name, u.role as organizer_role,
              u.is_coordinator as organizer_is_coordinator, u.verification_status as organizer_verified,
              (SELECT COUNT(*) FROM event_registrations er WHERE er.event_id = e.id) as registrations_count,
              er_me.id as my_reg_id, er_me.reminder_enabled as my_reminder, er_me.attended as my_attended
       FROM events e
       JOIN users u ON u.id = e.organizer_id
       LEFT JOIN event_registrations er_me ON er_me.event_id = e.id AND er_me.user_id = ?
       ORDER BY e.start_at ASC LIMIT 150`
    )
    .all(user.id) as Array<Record<string, unknown>>;

  const events = rows
    .filter((e) => {
      if (isBlockedBetween(user.id, String(e.organizer_id))) return false;
      if (e.moderation_status !== 'approved') {
        const isOwn = e.organizer_id === user.id;
        const canModThis =
          user.is_moderator ||
          (user.is_coordinator && user.college_id && e.college_id === user.college_id);
        if (!isOwn && !canModThis) return false;
      }

      if (filterMode === 'registered' && !e.my_reg_id) return false;
      if (filterMode === 'history' && !e.my_reg_id) return false;
      if (filterMode === 'moderation' && (!canModerate || e.moderation_status !== 'pending')) return false;
      if (filterMode === 'upcoming' && e.moderation_status !== 'approved' && e.organizer_id !== user.id) {
        return false;
      }

      if (scope === 'college' && e.scope !== 'college') return false;
      if (scope === 'inter-college' && e.scope !== 'inter-college') return false;
      if (category && e.category !== category) return false;
      if (collegeId && e.college_id !== collegeId) return false;
      if (q) {
        const hay = `${e.title} ${e.description} ${e.club_name} ${e.college_name} ${e.venue}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .map((e) => {
      const teams = db
        .prepare(
          `SELECT t.*, u.full_name as leader_name,
                  (SELECT COUNT(*) FROM event_team_members tm WHERE tm.team_id = t.id) as member_count,
                  EXISTS(SELECT 1 FROM event_team_members tm WHERE tm.team_id = t.id AND tm.user_id = ?) as is_member
           FROM event_teams t
           JOIN users u ON u.id = t.leader_id
           WHERE t.event_id = ?
           ORDER BY t.created_at DESC`
        )
        .all(user.id, e.id);

      return {
        ...e,
        organizerIsCoordinator: Boolean(e.organizer_is_coordinator),
        isRegistered: Boolean(e.my_reg_id),
        reminderEnabled: Boolean(e.my_reminder),
        attended: Boolean(e.my_attended),
        teams,
      };
    });

  res.json({ events });
});

campusRouter.post('/events', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { scope, category, title, description, startAt, endAt, venue, clubName, maxTeamSize } = req.body ?? {};

  if (scope !== 'college' && scope !== 'inter-college') {
    res.status(400).json({ error: 'Scope must be college or inter-college.' });
    return;
  }
  const validCategories = ['Technical', 'Cultural', 'Sports', 'Academic', 'Hackathon', 'Workshop', 'Seminar'];
  if (!validCategories.includes(category)) {
    res.status(400).json({ error: 'Please pick a valid event category.' });
    return;
  }
  if (typeof title !== 'string' || title.trim().length < 4) {
    res.status(400).json({ error: 'Event title must be at least 4 characters.' });
    return;
  }
  if (typeof description !== 'string' || description.trim().length < 10) {
    res.status(400).json({ error: 'Please provide an event description.' });
    return;
  }
  if (typeof startAt !== 'string' || typeof endAt !== 'string' || typeof venue !== 'string' || !startAt || !venue.trim()) {
    res.status(400).json({ error: 'Start time, end time, and venue are required.' });
    return;
  }

  const autoApprove = Boolean(user.is_coordinator || user.is_moderator);
  const moderationStatus = autoApprove ? 'approved' : 'pending';
  const id = `evt_${crypto.randomUUID().slice(0, 10)}`;

  db.prepare(
    `INSERT INTO events
     (id, organizer_id, college_id, college_name, scope, category, title, description, start_at, end_at, venue, club_name, max_team_size, moderation_status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    user.id,
    user.college_id,
    user.college_name || 'Multi-College',
    scope,
    category,
    title.trim().slice(0, 140),
    description.trim().slice(0, 2000),
    startAt,
    endAt || startAt,
    venue.trim().slice(0, 140),
    typeof clubName === 'string' ? clubName.trim().slice(0, 100) : '',
    Number.isFinite(Number(maxTeamSize)) ? Math.min(12, Math.max(1, Number(maxTeamSize))) : 4,
    moderationStatus,
    new Date().toISOString()
  );

  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(id);
  res.status(201).json({ event, autoApproved: autoApprove });
});

campusRouter.patch('/events/:id/moderate', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { status, note } = req.body ?? {};
  if (status !== 'approved' && status !== 'rejected') {
    res.status(400).json({ error: 'Status must be approved or rejected.' });
    return;
  }

  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id) as
    | { id: string; college_id: string | null }
    | undefined;
  if (!event) {
    res.status(404).json({ error: 'Event not found.' });
    return;
  }

  const allowed =
    Boolean(user.is_moderator) ||
    Boolean(user.is_coordinator && user.college_id && event.college_id === user.college_id);
  if (!allowed) {
    res.status(403).json({ error: 'Coordinator or Moderator privileges required.' });
    return;
  }

  db.prepare('UPDATE events SET moderation_status = ?, moderation_note = ? WHERE id = ?').run(
    status,
    typeof note === 'string' ? note.trim().slice(0, 300) : '',
    event.id
  );
  res.json({ id: event.id, moderationStatus: status });
});

campusRouter.post('/events/:id/register', requireAuth, (req: AuthenticatedRequest, res) => {
  const { action } = req.body ?? {};
  const event = db.prepare('SELECT id, moderation_status FROM events WHERE id = ?').get(req.params.id) as
    | { id: string; moderation_status: string }
    | undefined;
  if (!event || event.moderation_status !== 'approved') {
    res.status(404).json({ error: 'Approved event not found.' });
    return;
  }

  const existing = db
    .prepare('SELECT * FROM event_registrations WHERE event_id = ? AND user_id = ?')
    .get(event.id, req.user!.id) as
    | { id: string; reminder_enabled: number; attended: number }
    | undefined;

  if (action === 'toggle_reminder' && existing) {
    const nextVal = existing.reminder_enabled ? 0 : 1;
    db.prepare('UPDATE event_registrations SET reminder_enabled = ? WHERE id = ?').run(nextVal, existing.id);
    res.json({ registered: true, reminderEnabled: Boolean(nextVal) });
    return;
  }

  if (action === 'mark_attended' && existing) {
    const nextAtt = existing.attended ? 0 : 1;
    db.prepare('UPDATE event_registrations SET attended = ? WHERE id = ?').run(nextAtt, existing.id);
    res.json({ registered: true, attended: Boolean(nextAtt) });
    return;
  }

  if (existing) {
    db.prepare('DELETE FROM event_registrations WHERE id = ?').run(existing.id);
    res.json({ registered: false });
    return;
  }

  const id = `erg_${crypto.randomUUID().slice(0, 10)}`;
  db.prepare(
    `INSERT INTO event_registrations (id, event_id, user_id, reminder_enabled, attended, created_at)
     VALUES (?, ?, ?, 1, 0, ?)`
  ).run(id, event.id, req.user!.id, new Date().toISOString());
  res.status(201).json({ registered: true, reminderEnabled: true });
});

campusRouter.get('/events/:id/ics', requireAuth, (req: AuthenticatedRequest, res) => {
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id) as
    | {
        id: string;
        title: string;
        description: string;
        start_at: string;
        end_at: string;
        venue: string;
        college_name: string;
      }
    | undefined;
  if (!event) {
    res.status(404).json({ error: 'Event not found.' });
    return;
  }

  const toIcsDate = (iso: string) =>
    new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const escapeIcs = (str: string) =>
    str.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PeerBridge//Campus Events Hub//EN',
    'BEGIN:VEVENT',
    `UID:${event.id}@peerbridge`,
    `DTSTAMP:${toIcsDate(new Date().toISOString())}`,
    `DTSTART:${toIcsDate(event.start_at)}`,
    `DTEND:${toIcsDate(event.end_at || event.start_at)}`,
    `SUMMARY:${escapeIcs(event.title)}`,
    `DESCRIPTION:${escapeIcs(event.description)}`,
    `LOCATION:${escapeIcs(`${event.venue} (${event.college_name})`)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="peerbridge-${event.id}.ics"`);
  res.send(ics);
});

campusRouter.post('/events/:id/teams', requireAuth, (req: AuthenticatedRequest, res) => {
  const { teamName, lookingFor, maxMembers } = req.body ?? {};
  if (typeof teamName !== 'string' || typeof lookingFor !== 'string' || !teamName.trim() || !lookingFor.trim()) {
    res.status(400).json({ error: 'Team name and required roles/skills are required.' });
    return;
  }

  const event = db.prepare('SELECT id, max_team_size FROM events WHERE id = ?').get(req.params.id) as
    | { id: string; max_team_size: number }
    | undefined;
  if (!event) {
    res.status(404).json({ error: 'Event not found.' });
    return;
  }

  const teamId = `etm_${crypto.randomUUID().slice(0, 10)}`;
  const memId = `tmm_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const cappedMax = Math.min(event.max_team_size || 6, Math.max(2, Number(maxMembers) || 4));

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO event_teams (id, event_id, leader_id, team_name, looking_for, max_members, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(teamId, event.id, req.user!.id, teamName.trim().slice(0, 80), lookingFor.trim().slice(0, 200), cappedMax, now);

    db.prepare(
      `INSERT INTO event_team_members (id, team_id, user_id, joined_at) VALUES (?, ?, ?, ?)`
    ).run(memId, teamId, req.user!.id, now);
  });
  tx();

  res.status(201).json({ teamId });
});

campusRouter.post('/teams/:teamId/join', requireAuth, (req: AuthenticatedRequest, res) => {
  const team = db.prepare('SELECT id, max_members FROM event_teams WHERE id = ?').get(req.params.teamId) as
    | { id: string; max_members: number }
    | undefined;
  if (!team) {
    res.status(404).json({ error: 'Team not found.' });
    return;
  }

  const existing = db
    .prepare('SELECT id FROM event_team_members WHERE team_id = ? AND user_id = ?')
    .get(team.id, req.user!.id) as { id: string } | undefined;

  if (existing) {
    db.prepare('DELETE FROM event_team_members WHERE id = ?').run(existing.id);
    res.json({ joined: false });
    return;
  }

  const count = (
    db.prepare('SELECT COUNT(*) as count FROM event_team_members WHERE team_id = ?').get(team.id) as { count: number }
  ).count;
  if (count >= team.max_members) {
    res.status(409).json({ error: 'This team is already full.' });
    return;
  }

  db.prepare('INSERT INTO event_team_members (id, team_id, user_id, joined_at) VALUES (?, ?, ?, ?)').run(
    `tmm_${crypto.randomUUID().slice(0, 10)}`,
    team.id,
    req.user!.id,
    new Date().toISOString()
  );
  res.json({ joined: true });
});

// --- Inter-college Community ---
campusRouter.get('/communities', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT c.*, col.name as college_name,
              (SELECT COUNT(*) FROM community_posts cp WHERE cp.community_id = c.id) as post_count
       FROM communities c
       LEFT JOIN colleges col ON col.id = c.college_id
       ORDER BY c.scope DESC, c.created_at ASC`
    )
    .all();
  res.json({ communities: rows });
});

campusRouter.post('/communities', requireAuth, (req: AuthenticatedRequest, res) => {
  const { name, category, scope, description } = req.body ?? {};
  const validCats = ['Programming', 'Hackathons', 'Project Collaboration', 'Cultural', 'College', 'Achievements'];
  if (typeof name !== 'string' || name.trim().length < 3 || !validCats.includes(category)) {
    res.status(400).json({ error: 'Community name and category are required.' });
    return;
  }
  const validScope = scope === 'college' ? 'college' : 'inter-college';
  const id = `com_${crypto.randomUUID().slice(0, 10)}`;
  db.prepare(
    `INSERT INTO communities (id, name, category, scope, college_id, description, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    name.trim().slice(0, 80),
    category,
    validScope,
    validScope === 'college' ? req.user!.college_id : null,
    typeof description === 'string' ? description.trim().slice(0, 400) : '',
    new Date().toISOString()
  );
  const created = db.prepare('SELECT * FROM communities WHERE id = ?').get(id);
  res.status(201).json({ community: created });
});

campusRouter.get('/communities/:id/posts', requireAuth, (req: AuthenticatedRequest, res) => {
  const posts = db
    .prepare(
      `SELECT p.*, u.full_name as author_name, u.role as author_role, u.college_name as author_college,
              u.verification_status as author_verified,
              EXISTS(SELECT 1 FROM community_post_votes v WHERE v.user_id = ? AND v.post_id = p.id) as upvoted
       FROM community_posts p
       JOIN users u ON u.id = p.author_id
       WHERE p.community_id = ?
       ORDER BY p.created_at DESC LIMIT 100`
    )
    .all(req.user!.id, req.params.id) as Array<Record<string, unknown>>;

  const enriched = posts
    .filter((p) => !isBlockedBetween(req.user!.id, String(p.author_id)))
    .map((p) => {
      const comments = db
        .prepare(
          `SELECT cm.*, u.full_name as author_name, u.role as author_role, u.college_name as author_college
           FROM community_comments cm
           JOIN users u ON u.id = cm.author_id
           WHERE cm.post_id = ?
           ORDER BY cm.created_at ASC`
        )
        .all(p.id) as Array<Record<string, unknown>>;
      return {
        ...p,
        upvoted: Boolean(p.upvoted),
        comments: comments.filter((c) => !isBlockedBetween(req.user!.id, String(c.author_id))),
      };
    });

  res.json({ posts: enriched });
});

campusRouter.post('/communities/:id/posts', requireAuth, (req: AuthenticatedRequest, res) => {
  const { postType, title, body } = req.body ?? {};
  const validType = ['discussion', 'achievement', 'collaboration'].includes(postType) ? postType : 'discussion';
  if (typeof title !== 'string' || typeof body !== 'string' || title.trim().length < 4 || body.trim().length < 6) {
    res.status(400).json({ error: 'Post title and content are required.' });
    return;
  }

  const comm = db.prepare('SELECT id FROM communities WHERE id = ?').get(req.params.id);
  if (!comm) {
    res.status(404).json({ error: 'Community not found.' });
    return;
  }

  const id = `pst_${crypto.randomUUID().slice(0, 10)}`;
  db.prepare(
    `INSERT INTO community_posts (id, community_id, author_id, post_type, title, body, upvotes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(id, req.params.id, req.user!.id, validType, title.trim().slice(0, 140), body.trim().slice(0, 2000), new Date().toISOString());

  res.status(201).json({ id });
});

campusRouter.post('/posts/:postId/upvote', requireAuth, (req: AuthenticatedRequest, res) => {
  const post = db.prepare('SELECT id FROM community_posts WHERE id = ?').get(req.params.postId);
  if (!post) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }

  const existing = db
    .prepare('SELECT 1 FROM community_post_votes WHERE user_id = ? AND post_id = ?')
    .get(req.user!.id, req.params.postId);

  const tx = db.transaction(() => {
    if (existing) {
      db.prepare('DELETE FROM community_post_votes WHERE user_id = ? AND post_id = ?').run(
        req.user!.id,
        req.params.postId
      );
      db.prepare('UPDATE community_posts SET upvotes = MAX(0, upvotes - 1) WHERE id = ?').run(req.params.postId);
    } else {
      db.prepare('INSERT INTO community_post_votes (user_id, post_id) VALUES (?, ?)').run(
        req.user!.id,
        req.params.postId
      );
      db.prepare('UPDATE community_posts SET upvotes = upvotes + 1 WHERE id = ?').run(req.params.postId);
    }
  });
  tx();
  res.json({ upvoted: !existing });
});

campusRouter.post('/posts/:postId/comments', requireAuth, (req: AuthenticatedRequest, res) => {
  const { body } = req.body ?? {};
  if (typeof body !== 'string' || !body.trim()) {
    res.status(400).json({ error: 'Comment text is required.' });
    return;
  }
  const post = db.prepare('SELECT id FROM community_posts WHERE id = ?').get(req.params.postId);
  if (!post) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }
  const id = `cmt_${crypto.randomUUID().slice(0, 10)}`;
  db.prepare(
    `INSERT INTO community_comments (id, post_id, author_id, body, created_at) VALUES (?, ?, ?, ?, ?)`
  ).run(id, req.params.postId, req.user!.id, body.trim().slice(0, 1000), new Date().toISOString());
  res.status(201).json({ id });
});

// --- Opportunities ---
campusRouter.get('/opportunities', requireAuth, (req: AuthenticatedRequest, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const scope = typeof req.query.scope === 'string' ? req.query.scope : 'all';

  const rows = db
    .prepare(
      `SELECT o.*, u.full_name as author_name, u.college_name as author_college,
              app.status as my_status
       FROM opportunities o
       JOIN users u ON u.id = o.author_id
       LEFT JOIN opportunity_applications app ON app.opportunity_id = o.id AND app.user_id = ?
       ORDER BY o.created_at DESC LIMIT 120`
    )
    .all(req.user!.id) as Array<Record<string, unknown>>;

  const opportunities = rows
    .filter((o) => {
      if (isBlockedBetween(req.user!.id, String(o.author_id))) return false;
      if (o.scope === 'my_college' && req.user!.college_id && o.college_id !== req.user!.college_id) {
        return false;
      }
      if (scope === 'my_college' && o.college_id !== req.user!.college_id) return false;
      if (category && o.category !== category) return false;
      if (q) {
        const hay = `${o.title} ${o.organization} ${o.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .map((o) => {
      let skills: string[] = [];
      try {
        skills = JSON.parse(String(o.skills_json || '[]'));
      } catch {
        skills = [];
      }
      return { ...o, skills };
    });

  res.json({ opportunities });
});

campusRouter.post('/opportunities', requireAuth, (req: AuthenticatedRequest, res) => {
  const { category, title, organization, scope, deadline, applyUrl, description, skills } = req.body ?? {};
  const validCategories = [
    'Internship',
    'Hackathon',
    'Workshop',
    'Competition',
    'Volunteer',
    'Technical Club',
    'Project Collaboration',
  ];
  if (!validCategories.includes(category) || typeof title !== 'string' || typeof organization !== 'string' || typeof description !== 'string') {
    res.status(400).json({ error: 'Category, title, organization, and description are required.' });
    return;
  }
  const safeUrl = sanitizeHttpUrl(applyUrl);
  const safeSkills = Array.isArray(skills) ? skills.filter((s): s is string => typeof s === 'string').slice(0, 8) : [];
  const id = `opp_${crypto.randomUUID().slice(0, 10)}`;

  db.prepare(
    `INSERT INTO opportunities
     (id, author_id, college_id, category, title, organization, scope, deadline, apply_url, description, skills_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    req.user!.id,
    req.user!.college_id,
    category,
    title.trim().slice(0, 140),
    organization.trim().slice(0, 100),
    scope === 'my_college' ? 'my_college' : 'all_colleges',
    typeof deadline === 'string' ? deadline.trim().slice(0, 40) : '',
    safeUrl,
    description.trim().slice(0, 2000),
    JSON.stringify(safeSkills),
    new Date().toISOString()
  );
  res.status(201).json({ id });
});

campusRouter.post('/opportunities/:id/interact', requireAuth, (req: AuthenticatedRequest, res) => {
  const { status, note } = req.body ?? {};
  if (status !== 'saved' && status !== 'applied' && status !== 'remove') {
    res.status(400).json({ error: 'Invalid status.' });
    return;
  }

  if (status === 'remove') {
    db.prepare('DELETE FROM opportunity_applications WHERE opportunity_id = ? AND user_id = ?').run(
      req.params.id,
      req.user!.id
    );
    res.json({ status: null });
    return;
  }

  const existing = db
    .prepare('SELECT id FROM opportunity_applications WHERE opportunity_id = ? AND user_id = ?')
    .get(req.params.id, req.user!.id) as { id: string } | undefined;

  if (existing) {
    db.prepare('UPDATE opportunity_applications SET status = ?, note = ? WHERE id = ?').run(
      status,
      typeof note === 'string' ? note.trim().slice(0, 300) : '',
      existing.id
    );
  } else {
    db.prepare(
      `INSERT INTO opportunity_applications (id, opportunity_id, user_id, status, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      `oap_${crypto.randomUUID().slice(0, 10)}`,
      req.params.id,
      req.user!.id,
      status,
      typeof note === 'string' ? note.trim().slice(0, 300) : '',
      new Date().toISOString()
    );
  }
  res.json({ status });
});

// --- Trust, Verification & Moderation ---
campusRouter.get('/trust/status', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const hasPlatformModerator =
    (db.prepare('SELECT COUNT(*) as count FROM users WHERE is_moderator = 1').get() as { count: number }).count > 0;

  const blockedUsers = db
    .prepare(
      `SELECT b.id, b.blocked_id, b.created_at, u.full_name, u.college_name
       FROM user_blocks b
       JOIN users u ON u.id = b.blocked_id
       WHERE b.blocker_id = ?
       ORDER BY b.created_at DESC`
    )
    .all(user.id);

  const myVerifications = db
    .prepare('SELECT * FROM verification_requests WHERE user_id = ? ORDER BY created_at DESC')
    .all(user.id);

  const moderatorQueue =
    user.is_moderator || user.is_coordinator
      ? {
          pendingEvents: db
            .prepare(
              `SELECT e.*, u.full_name as organizer_name
               FROM events e JOIN users u ON u.id = e.organizer_id
               WHERE e.moderation_status = 'pending'
                 AND (? = 1 OR e.college_id = ?)
               ORDER BY e.created_at ASC`
            )
            .all(user.is_moderator ? 1 : 0, user.college_id ?? ''),
          pendingVerifications: user.is_moderator
            ? db
                .prepare(
                  `SELECT v.*, u.full_name, u.role, u.college_name
                   FROM verification_requests v JOIN users u ON u.id = v.user_id
                   WHERE v.status = 'pending' ORDER BY v.created_at ASC`
                )
                .all()
            : [],
          openReports: user.is_moderator
            ? db
                .prepare(
                  `SELECT r.*, u.full_name as reporter_name
                   FROM moderation_reports r JOIN users u ON u.id = r.reporter_id
                   WHERE r.status = 'open' ORDER BY r.created_at ASC`
                )
                .all()
            : [],
        }
      : null;

  res.json({
    hasPlatformModerator,
    blockedUsers,
    myVerifications,
    moderatorQueue,
  });
});

campusRouter.post('/trust/claim-moderator', requireAuth, (req: AuthenticatedRequest, res) => {
  const { passcode } = req.body ?? {};
  const configuredPasscode = process.env.MODERATOR_PASSCODE?.trim();

  if (configuredPasscode) {
    if (typeof passcode !== 'string' || passcode !== configuredPasscode) {
      res.status(403).json({ error: 'Invalid moderator passcode.' });
      return;
    }
    db.prepare(`UPDATE users SET is_moderator = 1, verification_status = 'verified' WHERE id = ?`).run(
      req.user!.id
    );
    res.json({ isModerator: true });
    return;
  }

  const existingMods = (
    db.prepare('SELECT COUNT(*) as count FROM users WHERE is_moderator = 1').get() as { count: number }
  ).count;
  if (existingMods > 0) {
    res.status(403).json({ error: 'Platform moderator has already been claimed.' });
    return;
  }

  db.prepare(`UPDATE users SET is_moderator = 1, verification_status = 'verified' WHERE id = ?`).run(req.user!.id);
  res.json({ isModerator: true });
});

campusRouter.post('/trust/verification-request', requireAuth, (req: AuthenticatedRequest, res) => {
  const { requestType, detail } = req.body ?? {};
  if (requestType !== 'college_student' && requestType !== 'club_coordinator') {
    res.status(400).json({ error: 'Invalid verification type.' });
    return;
  }
  if (typeof detail !== 'string' || detail.trim().length < 3) {
    res.status(400).json({ error: 'Please provide your roll number / ID reference or club details.' });
    return;
  }
  if (!req.user!.college_id) {
    res.status(400).json({ error: 'Please select your college in your profile before requesting verification.' });
    return;
  }

  const id = `ver_${crypto.randomUUID().slice(0, 10)}`;
  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO verification_requests (id, user_id, request_type, college_id, club_or_id_detail, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'pending', ?)`
    ).run(id, req.user!.id, requestType, req.user!.college_id, detail.trim().slice(0, 200), new Date().toISOString());

    if (requestType === 'college_student' && req.user!.verification_status === 'unverified') {
      db.prepare(`UPDATE users SET verification_status = 'pending', verification_note = ? WHERE id = ?`).run(
        detail.trim().slice(0, 200),
        req.user!.id
      );
    }
  });
  tx();
  res.status(201).json({ id, status: 'pending' });
});

campusRouter.patch('/trust/verification-request/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!req.user!.is_moderator) {
    res.status(403).json({ error: 'Moderator privileges required.' });
    return;
  }
  const { decision } = req.body ?? {};
  if (decision !== 'approved' && decision !== 'rejected') {
    res.status(400).json({ error: 'Decision must be approved or rejected.' });
    return;
  }

  const vReq = db.prepare('SELECT * FROM verification_requests WHERE id = ?').get(req.params.id) as
    | { id: string; user_id: string; request_type: string }
    | undefined;
  if (!vReq) {
    res.status(404).json({ error: 'Verification request not found.' });
    return;
  }

  const tx = db.transaction(() => {
    db.prepare('UPDATE verification_requests SET status = ?, reviewed_by = ? WHERE id = ?').run(
      decision,
      req.user!.id,
      vReq.id
    );
    if (decision === 'approved') {
      if (vReq.request_type === 'college_student') {
        db.prepare(`UPDATE users SET verification_status = 'verified' WHERE id = ?`).run(vReq.user_id);
      } else if (vReq.request_type === 'club_coordinator') {
        db.prepare(`UPDATE users SET is_coordinator = 1, verification_status = 'verified' WHERE id = ?`).run(
          vReq.user_id
        );
      }
    } else if (vReq.request_type === 'college_student') {
      db.prepare(`UPDATE users SET verification_status = 'unverified' WHERE id = ?`).run(vReq.user_id);
    }
  });
  tx();
  res.json({ id: vReq.id, status: decision });
});

campusRouter.post('/trust/block', requireAuth, (req: AuthenticatedRequest, res) => {
  const { targetUserId } = req.body ?? {};
  if (typeof targetUserId !== 'string' || !targetUserId || targetUserId === req.user!.id) {
    res.status(400).json({ error: 'Valid target user ID required.' });
    return;
  }
  const existing = db
    .prepare('SELECT id FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?')
    .get(req.user!.id, targetUserId) as { id: string } | undefined;

  if (existing) {
    db.prepare('DELETE FROM user_blocks WHERE id = ?').run(existing.id);
    res.json({ blocked: false });
    return;
  }

  db.prepare('INSERT INTO user_blocks (id, blocker_id, blocked_id, created_at) VALUES (?, ?, ?, ?)').run(
    `blk_${crypto.randomUUID().slice(0, 10)}`,
    req.user!.id,
    targetUserId,
    new Date().toISOString()
  );
  res.json({ blocked: true });
});

campusRouter.post('/trust/report', requireAuth, (req: AuthenticatedRequest, res) => {
  const { targetType, targetId, reason } = req.body ?? {};
  if (typeof targetType !== 'string' || typeof targetId !== 'string' || typeof reason !== 'string' || reason.trim().length < 5) {
    res.status(400).json({ error: 'Target and reason (5+ chars) are required.' });
    return;
  }
  const id = `rep_${crypto.randomUUID().slice(0, 10)}`;
  db.prepare(
    `INSERT INTO moderation_reports (id, reporter_id, target_type, target_id, reason, status, created_at)
     VALUES (?, ?, ?, ?, ?, 'open', ?)`
  ).run(id, req.user!.id, targetType.trim().slice(0, 40), targetId.trim().slice(0, 80), reason.trim().slice(0, 500), new Date().toISOString());
  res.status(201).json({ id, status: 'open' });
});

campusRouter.patch('/trust/reports/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!req.user!.is_moderator) {
    res.status(403).json({ error: 'Moderator privileges required.' });
    return;
  }
  const { status, resolutionNote } = req.body ?? {};
  if (status !== 'reviewed' && status !== 'dismissed') {
    res.status(400).json({ error: 'Status must be reviewed or dismissed.' });
    return;
  }
  db.prepare('UPDATE moderation_reports SET status = ?, resolution_note = ? WHERE id = ?').run(
    status,
    typeof resolutionNote === 'string' ? resolutionNote.trim().slice(0, 300) : '',
    req.params.id
  );
  res.json({ id: req.params.id, status });
});
