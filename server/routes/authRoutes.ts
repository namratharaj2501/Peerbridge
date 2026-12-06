import { Router } from 'express';
import crypto from 'node:crypto';
import { db } from '../db.ts';
import {
  hashPassword,
  verifyPassword,
  signAuthToken,
  setSessionCookie,
  clearSessionCookie,
  requireAuth,
  sanitizeHttpUrl,
  type AuthenticatedRequest,
} from '../auth.ts';

export const authRouter = Router();

function formatUserProfile(row: Record<string, unknown>, includeEmail = false) {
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
  const base: Record<string, unknown> = {
    id: row.id,
    fullName: row.full_name,
    role: row.role,
    isCoordinator: Boolean(row.is_coordinator),
    isModerator: Boolean(row.is_moderator),
    verificationStatus: row.verification_status,
    collegeId: row.college_id,
    collegeName: row.college_name,
    department: row.department,
    academicYear: row.academic_year,
    semester: row.semester,
    skills,
    bio: row.bio,
    rewardPoints: Number(row.reward_points || 0),
    thankYouCount: Number(row.thank_you_count || 0),
    badges,
    profileVisibility: row.profile_visibility,
    allowCrossCollegeDm: Boolean(row.allow_cross_college_dm),
    showAcademicDetails: Boolean(row.show_academic_details),
    showPortfolio: Boolean(row.show_portfolio),
    onboardingCompleted: Boolean(row.onboarding_completed),
    createdAt: row.created_at,
  };
  if (includeEmail) {
    base.email = row.email;
  }
  return base;
}

authRouter.get('/colleges', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const rows = q
    ? db
        .prepare(
          `SELECT id, name, short_name, city, state, verified
           FROM colleges
           WHERE LOWER(name) LIKE ? OR LOWER(short_name) LIKE ? OR LOWER(city) LIKE ?
           ORDER BY name ASC LIMIT 50`
        )
        .all(`%${q}%`, `%${q}%`, `%${q}%`)
    : db
        .prepare(
          `SELECT id, name, short_name, city, state, verified
           FROM colleges ORDER BY name ASC LIMIT 100`
        )
        .all();
  res.json({ colleges: rows });
});

authRouter.post('/auth/register', (req, res) => {
  const { fullName, email, password, role } = req.body ?? {};
  if (typeof fullName !== 'string' || fullName.trim().length < 2 || fullName.trim().length > 80) {
    res.status(400).json({ error: 'Please enter your full name (2–80 characters).' });
    return;
  }
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }
  if (role !== 'junior' && role !== 'senior') {
    res.status(400).json({ error: 'Please select whether you are a Junior or Senior.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists. Please use a different email.' });
    return;
  }

  const id = `usr_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  const passwordHash = hashPassword(password);

  db.prepare(
    `INSERT INTO users (id, full_name, email, password_hash, role, onboarding_completed, created_at)
     VALUES (?, ?, ?, ?, ?, 1, ?)`
  ).run(id, fullName.trim(), normalizedEmail, passwordHash, role, now);

  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>;
  const token = signAuthToken(id);
  setSessionCookie(res, token);
  res.status(201).json({ token, user: formatUserProfile(userRow, true) });
});

authRouter.post('/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

authRouter.post('/auth/login', (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail) as
    | (Record<string, unknown> & { id: string; password_hash: string })
    | undefined;

  if (!userRow || !verifyPassword(password, userRow.password_hash)) {
    res.status(401).json({ error: 'Incorrect email or password.' });
    return;
  }

  const token = signAuthToken(userRow.id);
  setSessionCookie(res, token);
  res.json({ token, user: formatUserProfile(userRow, true) });
});

authRouter.post('/auth/forgot-password', (req, res) => {
  const { email } = req.body ?? {};
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const user = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail) as
    | { id: string }
    | undefined;

  if (user) {
    const resetCode = String(crypto.randomInt(100000, 999999));
    const resetId = `rst_${crypto.randomUUID().slice(0, 10)}`;
    const expiresAt = Date.now() + 15 * 60 * 1000;
    db.prepare(
      `INSERT INTO password_resets (id, user_id, reset_code, expires_at, used, created_at)
       VALUES (?, ?, ?, ?, 0, ?)`
    ).run(resetId, user.id, resetCode, expiresAt, new Date().toISOString());
  }

  res.json({
    message:
      'If an account exists for that email, a password reset code has been generated. Ask your campus coordinator or use your verified session settings if email delivery is not configured.',
  });
});

authRouter.post('/auth/reset-password', (req, res) => {
  const { email, resetCode, newPassword } = req.body ?? {};
  if (typeof email !== 'string' || typeof resetCode !== 'string' || typeof newPassword !== 'string') {
    res.status(400).json({ error: 'Email, reset code, and new password are required.' });
    return;
  }
  if (newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    return;
  }

  const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email.trim().toLowerCase()) as
    | { id: string }
    | undefined;
  if (!user) {
    res.status(400).json({ error: 'Invalid or expired reset code.' });
    return;
  }

  const resetRow = db
    .prepare(
      `SELECT id, expires_at FROM password_resets
       WHERE user_id = ? AND reset_code = ? AND used = 0
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(user.id, resetCode.trim()) as { id: string; expires_at: number } | undefined;

  if (!resetRow || resetRow.expires_at < Date.now()) {
    res.status(400).json({ error: 'Invalid or expired reset code.' });
    return;
  }

  const tx = db.transaction(() => {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), user.id);
    db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(resetRow.id);
  });
  tx();

  res.json({ message: 'Password updated. You can now sign in with your new password.' });
});

authRouter.post('/auth/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || newPassword.length < 8) {
    res.status(400).json({ error: 'Current password and a new password (8+ chars) are required.' });
    return;
  }
  const userRow = db
    .prepare('SELECT password_hash FROM users WHERE id = ?')
    .get(req.user!.id) as { password_hash: string };
  if (!verifyPassword(currentPassword, userRow.password_hash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), req.user!.id);
  res.json({ message: 'Password changed successfully.' });
});

authRouter.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as Record<string, unknown>;
  const portfolio = db
    .prepare('SELECT * FROM portfolios WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.user!.id);
  const certificatesCount = db
    .prepare('SELECT COUNT(*) as count FROM thank_you_rewards WHERE senior_id = ? AND include_certificate = 1')
    .get(req.user!.id) as { count: number };

  res.json({
    user: formatUserProfile(userRow, true),
    portfolio,
    certificatesCount: certificatesCount.count,
  });
});

authRouter.patch('/profile/onboarding', requireAuth, (req: AuthenticatedRequest, res) => {
  const { skip, collegeId, customCollegeName, department, academicYear, semester, skills } = req.body ?? {};

  if (skip === true) {
    db.prepare('UPDATE users SET onboarding_completed = 1 WHERE id = ?').run(req.user!.id);
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as Record<string, unknown>;
    res.json({ user: formatUserProfile(updated, true) });
    return;
  }

  let resolvedCollegeId: string | null = null;
  let resolvedCollegeName = '';

  if (typeof customCollegeName === 'string' && customCollegeName.trim().length > 1) {
    const cleanName = customCollegeName.trim().slice(0, 120);
    const existingCol = db
      .prepare('SELECT id, name FROM colleges WHERE LOWER(name) = LOWER(?)')
      .get(cleanName) as { id: string; name: string } | undefined;

    if (existingCol) {
      resolvedCollegeId = existingCol.id;
      resolvedCollegeName = existingCol.name;
    } else {
      resolvedCollegeId = `col_${crypto.randomUUID().slice(0, 10)}`;
      resolvedCollegeName = cleanName;
      db.prepare(
        `INSERT INTO colleges (id, name, short_name, city, state, verified, created_at)
         VALUES (?, ?, ?, '', '', 0, ?)`
      ).run(resolvedCollegeId, cleanName, cleanName.slice(0, 20), new Date().toISOString());
    }
  } else if (typeof collegeId === 'string' && collegeId.trim()) {
    const col = db.prepare('SELECT id, name FROM colleges WHERE id = ?').get(collegeId.trim()) as
      | { id: string; name: string }
      | undefined;
    if (!col) {
      res.status(400).json({ error: 'Selected college was not found.' });
      return;
    }
    resolvedCollegeId = col.id;
    resolvedCollegeName = col.name;
  }

  const safeSkills = Array.isArray(skills)
    ? skills
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim().slice(0, 32))
        .slice(0, 15)
    : [];

  db.prepare(
    `UPDATE users
     SET college_id = ?, college_name = ?, department = ?, academic_year = ?, semester = ?,
         skills_json = ?, onboarding_completed = 1
     WHERE id = ?`
  ).run(
    resolvedCollegeId,
    resolvedCollegeName,
    typeof department === 'string' ? department.trim().slice(0, 80) : '',
    typeof academicYear === 'string' ? academicYear.trim().slice(0, 40) : '',
    typeof semester === 'string' ? semester.trim().slice(0, 40) : '',
    JSON.stringify(safeSkills),
    req.user!.id
  );

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as Record<string, unknown>;
  res.json({ user: formatUserProfile(updated, true) });
});

authRouter.patch('/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const {
    fullName,
    collegeId,
    customCollegeName,
    department,
    academicYear,
    semester,
    skills,
    bio,
    profileVisibility,
    allowCrossCollegeDm,
    showAcademicDetails,
    showPortfolio,
  } = req.body ?? {};

  let resolvedCollegeId = req.user!.college_id;
  let resolvedCollegeName = req.user!.college_name;

  if (typeof customCollegeName === 'string' && customCollegeName.trim().length > 1) {
    const cleanName = customCollegeName.trim().slice(0, 120);
    const existingCol = db
      .prepare('SELECT id, name FROM colleges WHERE LOWER(name) = LOWER(?)')
      .get(cleanName) as { id: string; name: string } | undefined;
    if (existingCol) {
      resolvedCollegeId = existingCol.id;
      resolvedCollegeName = existingCol.name;
    } else {
      resolvedCollegeId = `col_${crypto.randomUUID().slice(0, 10)}`;
      resolvedCollegeName = cleanName;
      db.prepare(
        `INSERT INTO colleges (id, name, short_name, city, state, verified, created_at)
         VALUES (?, ?, ?, '', '', 0, ?)`
      ).run(resolvedCollegeId, cleanName, cleanName.slice(0, 20), new Date().toISOString());
    }
  } else if (typeof collegeId === 'string' && collegeId.trim()) {
    const col = db.prepare('SELECT id, name FROM colleges WHERE id = ?').get(collegeId.trim()) as
      | { id: string; name: string }
      | undefined;
    if (col) {
      resolvedCollegeId = col.id;
      resolvedCollegeName = col.name;
    }
  }

  const safeSkills = Array.isArray(skills)
    ? JSON.stringify(
        skills
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s) => s.trim().slice(0, 32))
          .slice(0, 15)
      )
    : req.user!.skills_json;

  const validVisibility =
    profileVisibility === 'all_colleges' ||
    profileVisibility === 'my_college' ||
    profileVisibility === 'connections_only'
      ? profileVisibility
      : req.user!.profile_visibility;

  db.prepare(
    `UPDATE users
     SET full_name = ?, college_id = ?, college_name = ?, department = ?, academic_year = ?, semester = ?,
         skills_json = ?, bio = ?, profile_visibility = ?, allow_cross_college_dm = ?,
         show_academic_details = ?, show_portfolio = ?
     WHERE id = ?`
  ).run(
    typeof fullName === 'string' && fullName.trim().length >= 2
      ? fullName.trim().slice(0, 80)
      : req.user!.full_name,
    resolvedCollegeId,
    resolvedCollegeName,
    typeof department === 'string' ? department.trim().slice(0, 80) : req.user!.department,
    typeof academicYear === 'string' ? academicYear.trim().slice(0, 40) : req.user!.academic_year,
    typeof semester === 'string' ? semester.trim().slice(0, 40) : req.user!.semester,
    safeSkills,
    typeof bio === 'string' ? bio.trim().slice(0, 500) : req.user!.bio,
    validVisibility,
    typeof allowCrossCollegeDm === 'boolean'
      ? allowCrossCollegeDm
        ? 1
        : 0
      : req.user!.allow_cross_college_dm,
    typeof showAcademicDetails === 'boolean'
      ? showAcademicDetails
        ? 1
        : 0
      : req.user!.show_academic_details,
    typeof showPortfolio === 'boolean' ? (showPortfolio ? 1 : 0) : req.user!.show_portfolio,
    req.user!.id
  );

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as Record<string, unknown>;
  res.json({ user: formatUserProfile(updated, true) });
});

authRouter.post('/profile/portfolio', requireAuth, (req: AuthenticatedRequest, res) => {
  const { type, title, organization, duration, description, skills, link } = req.body ?? {};
  if (type !== 'project' && type !== 'internship') {
    res.status(400).json({ error: 'Portfolio type must be project or internship.' });
    return;
  }
  if (typeof title !== 'string' || title.trim().length < 2) {
    res.status(400).json({ error: 'Title is required.' });
    return;
  }
  if (typeof description !== 'string' || description.trim().length < 5) {
    res.status(400).json({ error: 'Description is required.' });
    return;
  }

  const safeLink = sanitizeHttpUrl(link);
  const safeSkills = Array.isArray(skills)
    ? skills.filter((s): s is string => typeof s === 'string').slice(0, 10)
    : [];

  const id = `prt_${crypto.randomUUID().slice(0, 10)}`;
  db.prepare(
    `INSERT INTO portfolios (id, user_id, type, title, organization, duration, description, skills_json, link, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    req.user!.id,
    type,
    title.trim().slice(0, 120),
    typeof organization === 'string' ? organization.trim().slice(0, 100) : '',
    typeof duration === 'string' ? duration.trim().slice(0, 60) : '',
    description.trim().slice(0, 800),
    JSON.stringify(safeSkills),
    safeLink,
    new Date().toISOString()
  );

  const item = db.prepare('SELECT * FROM portfolios WHERE id = ?').get(id);
  res.status(201).json({ item });
});

authRouter.delete('/profile/portfolio/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const result = db
    .prepare('DELETE FROM portfolios WHERE id = ? AND user_id = ?')
    .run(req.params.id, req.user!.id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Portfolio item not found.' });
    return;
  }
  res.json({ deleted: true });
});
