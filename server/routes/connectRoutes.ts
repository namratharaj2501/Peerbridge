import { Router } from 'express';
import crypto from 'node:crypto';
import { db } from '../db.ts';
import { requireAuth, type AuthenticatedRequest } from '../auth.ts';

export const connectRouter = Router();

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

function getConnectionBetween(userA: string, userB: string) {
  return db
    .prepare(
      `SELECT * FROM connections
       WHERE (requester_id = ? AND recipient_id = ?) OR (requester_id = ? AND recipient_id = ?)
       LIMIT 1`
    )
    .get(userA, userB, userB, userA) as
    | { id: string; requester_id: string; recipient_id: string; status: string }
    | undefined;
}

connectRouter.get('/students', requireAuth, (req: AuthenticatedRequest, res) => {
  const viewer = req.user!;
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const collegeScope = typeof req.query.collegeScope === 'string' ? req.query.collegeScope : 'all';
  const collegeId = typeof req.query.collegeId === 'string' ? req.query.collegeId.trim() : '';
  const department = typeof req.query.department === 'string' ? req.query.department.trim() : '';
  const year = typeof req.query.year === 'string' ? req.query.year.trim() : '';
  const roleFilter = typeof req.query.role === 'string' ? req.query.role.trim() : '';
  const skillFilter = typeof req.query.skill === 'string' ? req.query.skill.trim().toLowerCase() : '';

  const rows = db
    .prepare(
      `SELECT id, full_name, role, is_coordinator, verification_status, college_id, college_name,
              department, academic_year, semester, skills_json, bio, reward_points,
              thank_you_count, badges_json,
              profile_visibility, allow_cross_college_dm, show_academic_details, show_portfolio, created_at
       FROM users
       WHERE id != ?
       ORDER BY thank_you_count DESC, reward_points DESC, created_at DESC
       LIMIT 200`
    )
    .all(viewer.id) as Array<Record<string, unknown>>;

  const students = rows
    .filter((row) => {
      const targetId = String(row.id);
      if (isBlockedBetween(viewer.id, targetId)) return false;

      const conn = getConnectionBetween(viewer.id, targetId);
      const isConnected = conn?.status === 'accepted';
      const visibility = String(row.profile_visibility || 'all_colleges');

      if (visibility === 'my_college' && (!viewer.college_id || viewer.college_id !== row.college_id)) {
        return false;
      }
      if (visibility === 'connections_only' && !isConnected) {
        return false;
      }

      if (collegeScope === 'my_college' && (!viewer.college_id || row.college_id !== viewer.college_id)) {
        return false;
      }
      if (collegeScope === 'other_colleges' && viewer.college_id && row.college_id === viewer.college_id) {
        return false;
      }
      if (collegeId && row.college_id !== collegeId) return false;
      if (department && row.department !== department) return false;
      if (year && row.academic_year !== year) return false;
      if ((roleFilter === 'senior' || roleFilter === 'junior') && row.role !== roleFilter) return false;

      let skills: string[] = [];
      try {
        skills = JSON.parse(String(row.skills_json || '[]'));
      } catch {
        skills = [];
      }

      if (skillFilter && !skills.some((s) => s.toLowerCase().includes(skillFilter))) {
        return false;
      }

      if (q) {
        const hay = `${row.full_name} ${row.college_name} ${row.department} ${row.bio} ${skills.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    })
    .map((row) => {
      const targetId = String(row.id);
      const conn = getConnectionBetween(viewer.id, targetId);
      let connectionStatus: string = 'none';
      if (conn) {
        if (conn.status === 'accepted') connectionStatus = 'accepted';
        else if (conn.status === 'pending') {
          connectionStatus = conn.requester_id === viewer.id ? 'pending_sent' : 'pending_received';
        } else if (conn.status === 'rejected') {
          connectionStatus = 'rejected';
        }
      }

      let skills: string[] = [];
      let badges: string[] = [];
      try {
        skills = JSON.parse(String(row.skills_json || '[]'));
      } catch {
        skills = [];
      }
      try {
        badges = JSON.parse(String(row.badges_json || '[]'));
      } catch {
        badges = [];
      }

      const certStats = db
        .prepare(
          `SELECT COUNT(*) as rewardsCount,
                  SUM(CASE WHEN include_certificate = 1 THEN 1 ELSE 0 END) as certificatesCount
           FROM thank_you_rewards WHERE senior_id = ?`
        )
        .get(targetId) as { rewardsCount: number; certificatesCount: number | null };

      const slots = db
        .prepare('SELECT * FROM mentor_slots WHERE senior_id = ? AND is_active = 1 ORDER BY created_at DESC')
        .all(targetId);

      const portfolio =
        row.show_portfolio
          ? db.prepare('SELECT * FROM portfolios WHERE user_id = ? ORDER BY created_at DESC').all(targetId)
          : [];

      return {
        id: targetId,
        fullName: row.full_name,
        role: row.role,
        isCoordinator: Boolean(row.is_coordinator),
        verificationStatus: row.verification_status,
        collegeId: row.college_id,
        collegeName: row.college_name,
        department: row.show_academic_details ? row.department : '',
        academicYear: row.show_academic_details ? row.academic_year : '',
        semester: row.show_academic_details ? row.semester : '',
        skills,
        bio: row.bio,
        rewardPoints: Number(row.reward_points || 0),
        thankYouCount: Number(row.thank_you_count || 0),
        badges,
        rewardsCount: Number(certStats.rewardsCount || 0),
        certificatesCount: Number(certStats.certificatesCount || 0),
        allowCrossCollegeDm: Boolean(row.allow_cross_college_dm),
        connectionStatus,
        connectionId: conn?.id ?? null,
        mentorSlots: slots,
        portfolio,
      };
    });

  res.json({ students });
});

connectRouter.get('/students/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const viewer = req.user!;
  const targetId = req.params.id;

  if (isBlockedBetween(viewer.id, targetId)) {
    res.status(403).json({ error: 'You cannot view this profile.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT id, full_name, role, is_coordinator, verification_status, college_id, college_name,
              department, academic_year, semester, skills_json, bio, reward_points,
              thank_you_count, badges_json,
              profile_visibility, allow_cross_college_dm, show_academic_details, show_portfolio, created_at
       FROM users WHERE id = ?`
    )
    .get(targetId) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }

  const conn = getConnectionBetween(viewer.id, targetId);
  const visibility = String(row.profile_visibility || 'all_colleges');
  if (
    targetId !== viewer.id &&
    ((visibility === 'my_college' && (!viewer.college_id || viewer.college_id !== row.college_id)) ||
      (visibility === 'connections_only' && conn?.status !== 'accepted'))
  ) {
    res.status(403).json({ error: 'This student limits profile visibility.' });
    return;
  }

  let skills: string[] = [];
  let badges: string[] = [];
  try {
    skills = JSON.parse(String(row.skills_json || '[]'));
  } catch {
    skills = [];
  }
  try {
    badges = JSON.parse(String(row.badges_json || '[]'));
  } catch {
    badges = [];
  }

  const portfolio = row.show_portfolio
    ? db.prepare('SELECT * FROM portfolios WHERE user_id = ? ORDER BY created_at DESC').all(targetId)
    : [];

  const mentorSlots = db
    .prepare('SELECT * FROM mentor_slots WHERE senior_id = ? AND is_active = 1 ORDER BY created_at DESC')
    .all(targetId);

  const certificates = db
    .prepare(
      `SELECT r.*, j.full_name as junior_name, j.college_name as junior_college, d.title as doubt_title, d.subject as doubt_subject
       FROM thank_you_rewards r
       JOIN users j ON j.id = r.junior_id
       LEFT JOIN doubts d ON d.id = r.doubt_id
       WHERE r.senior_id = ?
       ORDER BY r.created_at DESC`
    )
    .all(targetId);

  res.json({
    student: {
      id: row.id,
      fullName: row.full_name,
      role: row.role,
      isCoordinator: Boolean(row.is_coordinator),
      verificationStatus: row.verification_status,
      collegeId: row.college_id,
      collegeName: row.college_name,
      department: row.show_academic_details ? row.department : '',
      academicYear: row.show_academic_details ? row.academic_year : '',
      semester: row.show_academic_details ? row.semester : '',
      skills,
      bio: row.bio,
      rewardPoints: Number(row.reward_points || 0),
      thankYouCount: Number(row.thank_you_count || 0),
      badges,
      allowCrossCollegeDm: Boolean(row.allow_cross_college_dm),
      connectionStatus: conn ? conn.status : 'none',
      portfolio,
      mentorSlots,
      certificates,
    },
  });
});

connectRouter.get('/connections', requireAuth, (req: AuthenticatedRequest, res) => {
  const uid = req.user!.id;
  const rows = db
    .prepare(
      `SELECT c.*,
              req_u.full_name as requester_name, req_u.role as requester_role, req_u.college_name as requester_college, req_u.department as requester_dept, req_u.verification_status as requester_verified,
              rec_u.full_name as recipient_name, rec_u.role as recipient_role, rec_u.college_name as recipient_college, rec_u.department as recipient_dept, rec_u.verification_status as recipient_verified
       FROM connections c
       JOIN users req_u ON req_u.id = c.requester_id
       JOIN users rec_u ON rec_u.id = c.recipient_id
       WHERE c.requester_id = ? OR c.recipient_id = ?
       ORDER BY c.updated_at DESC`
    )
    .all(uid, uid) as Array<Record<string, unknown>>;

  const filtered = rows.filter(
    (r) => !isBlockedBetween(String(r.requester_id), String(r.recipient_id))
  );

  res.json({ connections: filtered });
});

connectRouter.post('/connections/request', requireAuth, (req: AuthenticatedRequest, res) => {
  const requesterId = req.user!.id;
  const { recipientId, note } = req.body ?? {};
  if (typeof recipientId !== 'string' || !recipientId || recipientId === requesterId) {
    res.status(400).json({ error: 'Valid recipient is required.' });
    return;
  }

  if (isBlockedBetween(requesterId, recipientId)) {
    res.status(403).json({ error: 'Cannot send connection request to this user.' });
    return;
  }

  const recipient = db.prepare('SELECT id FROM users WHERE id = ?').get(recipientId);
  if (!recipient) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }

  const existing = getConnectionBetween(requesterId, recipientId);
  if (existing) {
    if (existing.status === 'rejected') {
      const now = new Date().toISOString();
      db.prepare(
        `UPDATE connections SET requester_id = ?, recipient_id = ?, status = 'pending', note = ?, updated_at = ?
         WHERE id = ?`
      ).run(requesterId, recipientId, typeof note === 'string' ? note.trim().slice(0, 200) : '', now, existing.id);
      res.status(201).json({ status: 'pending', id: existing.id });
      return;
    }
    res.status(409).json({ error: 'Connection request already exists or is accepted.' });
    return;
  }

  const id = `con_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO connections (id, requester_id, recipient_id, status, note, created_at, updated_at)
     VALUES (?, ?, ?, 'pending', ?, ?, ?)`
  ).run(id, requesterId, recipientId, typeof note === 'string' ? note.trim().slice(0, 200) : '', now, now);

  res.status(201).json({ id, status: 'pending' });
});

connectRouter.post('/connections/:id/respond', requireAuth, (req: AuthenticatedRequest, res) => {
  const { decision } = req.body ?? {};
  if (decision !== 'accepted' && decision !== 'rejected') {
    res.status(400).json({ error: 'Decision must be accepted or rejected.' });
    return;
  }

  const conn = db.prepare('SELECT * FROM connections WHERE id = ?').get(req.params.id) as
    | { id: string; recipient_id: string; status: string }
    | undefined;

  if (!conn || conn.recipient_id !== req.user!.id) {
    res.status(404).json({ error: 'Connection request not found.' });
    return;
  }

  db.prepare('UPDATE connections SET status = ?, updated_at = ? WHERE id = ?').run(
    decision,
    new Date().toISOString(),
    conn.id
  );
  res.json({ id: conn.id, status: decision });
});

connectRouter.get('/messages/threads', requireAuth, (req: AuthenticatedRequest, res) => {
  const uid = req.user!.id;
  const rows = db
    .prepare(
      `SELECT m.*,
              s.full_name as sender_name, s.role as sender_role, s.college_name as sender_college,
              r.full_name as recipient_name, r.role as recipient_role, r.college_name as recipient_college
       FROM messages m
       JOIN users s ON s.id = m.sender_id
       JOIN users r ON r.id = m.recipient_id
       WHERE m.sender_id = ? OR m.recipient_id = ?
       ORDER BY m.created_at DESC`
    )
    .all(uid, uid) as Array<Record<string, unknown>>;

  const threadMap = new Map<string, Record<string, unknown>>();
  for (const row of rows) {
    const peerId = row.sender_id === uid ? String(row.recipient_id) : String(row.sender_id);
    if (isBlockedBetween(uid, peerId)) continue;
    if (!threadMap.has(peerId)) {
      const unreadRow = db
        .prepare(
          `SELECT COUNT(*) as count FROM messages
           WHERE sender_id = ? AND recipient_id = ? AND read_at IS NULL`
        )
        .get(peerId, uid) as { count: number };

      threadMap.set(peerId, {
        peerId,
        peerName: row.sender_id === uid ? row.recipient_name : row.sender_name,
        peerRole: row.sender_id === uid ? row.recipient_role : row.sender_role,
        peerCollege: row.sender_id === uid ? row.recipient_college : row.sender_college,
        lastMessage: row.body,
        lastMessageAt: row.created_at,
        unreadCount: unreadRow.count,
      });
    }
  }

  res.json({ threads: Array.from(threadMap.values()) });
});

connectRouter.get('/messages/:peerId', requireAuth, (req: AuthenticatedRequest, res) => {
  const uid = req.user!.id;
  const peerId = req.params.peerId;
  if (isBlockedBetween(uid, peerId)) {
    res.status(403).json({ error: 'Messaging is unavailable with this user.' });
    return;
  }

  const peer = db
    .prepare('SELECT id, full_name, role, college_name, verification_status FROM users WHERE id = ?')
    .get(peerId);
  if (!peer) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }

  db.prepare(
    `UPDATE messages SET read_at = ? WHERE sender_id = ? AND recipient_id = ? AND read_at IS NULL`
  ).run(new Date().toISOString(), peerId, uid);

  const messages = db
    .prepare(
      `SELECT * FROM messages
       WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)
       ORDER BY created_at ASC LIMIT 200`
    )
    .all(uid, peerId, peerId, uid);

  res.json({ peer, messages });
});

connectRouter.post('/messages', requireAuth, (req: AuthenticatedRequest, res) => {
  const sender = req.user!;
  const { recipientId, body } = req.body ?? {};
  if (typeof recipientId !== 'string' || typeof body !== 'string' || !body.trim()) {
    res.status(400).json({ error: 'Recipient and message text are required.' });
    return;
  }
  if (recipientId === sender.id) {
    res.status(400).json({ error: 'Cannot message yourself.' });
    return;
  }
  if (isBlockedBetween(sender.id, recipientId)) {
    res.status(403).json({ error: 'Messaging is blocked between these accounts.' });
    return;
  }

  const recipient = db
    .prepare('SELECT id, college_id, allow_cross_college_dm FROM users WHERE id = ?')
    .get(recipientId) as
    | { id: string; college_id: string | null; allow_cross_college_dm: number }
    | undefined;
  if (!recipient) {
    res.status(404).json({ error: 'Recipient not found.' });
    return;
  }

  const conn = getConnectionBetween(sender.id, recipientId);
  const sameCollege = sender.college_id && recipient.college_id && sender.college_id === recipient.college_id;
  if (!sameCollege && conn?.status !== 'accepted' && !recipient.allow_cross_college_dm) {
    res.status(403).json({
      error: 'This student restricts cross-college direct messages to accepted connections.',
    });
    return;
  }

  const id = `msg_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO messages (id, sender_id, recipient_id, body, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(id, sender.id, recipientId, body.trim().slice(0, 2000), now);

  const created = db.prepare('SELECT * FROM messages WHERE id = ?').get(id);
  res.status(201).json({ message: created });
});

connectRouter.get('/mentorship/slots', requireAuth, (req: AuthenticatedRequest, res) => {
  const slots = db
    .prepare(
      `SELECT ms.*, u.full_name as senior_name, u.college_name, u.department, u.verification_status, u.reward_points
       FROM mentor_slots ms
       JOIN users u ON u.id = ms.senior_id
       WHERE ms.is_active = 1
       ORDER BY ms.created_at DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const visible = slots.filter((s) => !isBlockedBetween(req.user!.id, String(s.senior_id)));
  res.json({ slots: visible });
});

connectRouter.post('/mentorship/slots', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.user!.role !== 'senior') {
    res.status(403).json({ error: 'Only Senior mentors can publish availability slots.' });
    return;
  }
  const { dayLabel, timeWindow, topic, mode } = req.body ?? {};
  if (
    typeof dayLabel !== 'string' ||
    typeof timeWindow !== 'string' ||
    typeof topic !== 'string' ||
    !dayLabel.trim() ||
    !timeWindow.trim() ||
    !topic.trim()
  ) {
    res.status(400).json({ error: 'Day, time window, and mentorship topic are required.' });
    return;
  }

  const id = `slt_${crypto.randomUUID().slice(0, 10)}`;
  db.prepare(
    `INSERT INTO mentor_slots (id, senior_id, college_id, day_label, time_window, topic, mode, is_active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`
  ).run(
    id,
    req.user!.id,
    req.user!.college_id,
    dayLabel.trim().slice(0, 40),
    timeWindow.trim().slice(0, 40),
    topic.trim().slice(0, 120),
    typeof mode === 'string' && mode.trim() ? mode.trim().slice(0, 30) : 'Online',
    new Date().toISOString()
  );

  const slot = db.prepare('SELECT * FROM mentor_slots WHERE id = ?').get(id);
  res.status(201).json({ slot });
});

connectRouter.delete('/mentorship/slots/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const result = db
    .prepare('DELETE FROM mentor_slots WHERE id = ? AND senior_id = ?')
    .run(req.params.id, req.user!.id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Slot not found.' });
    return;
  }
  res.json({ deleted: true });
});

connectRouter.get('/mentorship/bookings', requireAuth, (req: AuthenticatedRequest, res) => {
  const uid = req.user!.id;
  const bookings = db
    .prepare(
      `SELECT b.*,
              s.full_name as senior_name, s.college_name as senior_college,
              j.full_name as junior_name, j.college_name as junior_college
       FROM mentorship_bookings b
       JOIN users s ON s.id = b.senior_id
       JOIN users j ON j.id = b.junior_id
       WHERE b.senior_id = ? OR b.junior_id = ?
       ORDER BY b.created_at DESC`
    )
    .all(uid, uid);
  res.json({ bookings });
});

connectRouter.post('/mentorship/bookings', requireAuth, (req: AuthenticatedRequest, res) => {
  const { slotId, seniorId, topic, scheduledFor, notes } = req.body ?? {};
  if (typeof seniorId !== 'string' || typeof topic !== 'string' || typeof scheduledFor !== 'string') {
    res.status(400).json({ error: 'Senior, topic, and preferred date/time are required.' });
    return;
  }
  if (seniorId === req.user!.id) {
    res.status(400).json({ error: 'Cannot book mentorship with yourself.' });
    return;
  }
  if (isBlockedBetween(req.user!.id, seniorId)) {
    res.status(403).json({ error: 'Booking unavailable for this user.' });
    return;
  }

  const senior = db.prepare('SELECT id, role FROM users WHERE id = ?').get(seniorId) as
    | { id: string; role: string }
    | undefined;
  if (!senior || senior.role !== 'senior') {
    res.status(400).json({ error: 'Selected mentor was not found.' });
    return;
  }

  const id = `bkg_${crypto.randomUUID().slice(0, 10)}`;
  db.prepare(
    `INSERT INTO mentorship_bookings (id, slot_id, senior_id, junior_id, topic, scheduled_for, notes, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
  ).run(
    id,
    typeof slotId === 'string' && slotId ? slotId : null,
    seniorId,
    req.user!.id,
    topic.trim().slice(0, 120),
    scheduledFor.trim().slice(0, 80),
    typeof notes === 'string' ? notes.trim().slice(0, 400) : '',
    new Date().toISOString()
  );

  const booking = db.prepare('SELECT * FROM mentorship_bookings WHERE id = ?').get(id);
  res.status(201).json({ booking });
});

connectRouter.patch('/mentorship/bookings/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const { status } = req.body ?? {};
  if (!['confirmed', 'completed', 'cancelled'].includes(status)) {
    res.status(400).json({ error: 'Invalid booking status.' });
    return;
  }

  const booking = db.prepare('SELECT * FROM mentorship_bookings WHERE id = ?').get(req.params.id) as
    | { id: string; senior_id: string; junior_id: string }
    | undefined;
  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }

  if ((status === 'confirmed' || status === 'completed') && booking.senior_id !== req.user!.id) {
    res.status(403).json({ error: 'Only the mentor can confirm or complete a session.' });
    return;
  }
  if (
    status === 'cancelled' &&
    booking.senior_id !== req.user!.id &&
    booking.junior_id !== req.user!.id
  ) {
    res.status(403).json({ error: 'Permission denied.' });
    return;
  }

  db.prepare('UPDATE mentorship_bookings SET status = ? WHERE id = ?').run(status, booking.id);
  res.json({ id: booking.id, status });
});
