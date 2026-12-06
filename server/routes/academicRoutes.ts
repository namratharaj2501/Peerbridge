import { Router } from 'express';
import crypto from 'node:crypto';
import { db } from '../db.ts';
import { requireAuth, type AuthenticatedRequest } from '../auth.ts';
import { matchBestSenior, generateSeniorDoubtAnswer } from '../gemini.ts';

export const academicRouter = Router();

const BADGE_BASE_POINTS: Record<string, number> = {
  'Helpful Senior': 25,
  'Quick Responder': 35,
  'Doubt Solver': 30,
  'Concept Clarifier': 25,
};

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

academicRouter.get('/doubts', requireAuth, (req: AuthenticatedRequest, res) => {
  const viewer = req.user!;
  const tab = typeof req.query.tab === 'string' ? req.query.tab : 'all';
  const subject = typeof req.query.subject === 'string' ? req.query.subject.trim().toLowerCase() : '';
  const semester = typeof req.query.semester === 'string' ? req.query.semester.trim() : '';
  const collegeScope = typeof req.query.collegeScope === 'string' ? req.query.collegeScope : 'all';
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

  let viewerSkills: string[] = [];
  try {
    viewerSkills = JSON.parse(viewer.skills_json || '[]').map((s: string) => s.toLowerCase());
  } catch {
    viewerSkills = [];
  }

  const rows = db
    .prepare(
      `SELECT d.*, u.full_name as author_name, u.role as author_role, u.college_name as author_college,
              u.department as author_dept, u.verification_status as author_verified
       FROM doubts d
       JOIN users u ON u.id = d.author_id
       ORDER BY d.created_at DESC LIMIT 150`
    )
    .all() as Array<Record<string, unknown>>;

  const filtered = rows
    .filter((d) => {
      if (isBlockedBetween(viewer.id, String(d.author_id))) return false;
      if (d.scope === 'my_college' && viewer.college_id && d.college_id && d.college_id !== viewer.college_id) {
        return false;
      }
      if (tab === 'my_doubts' && d.author_id !== viewer.id) return false;

      let dSkills: string[] = [];
      try {
        dSkills = JSON.parse(String(d.skills_json || '[]'));
      } catch {
        dSkills = [];
      }

      if (tab === 'doubts_for_me' && viewer.role === 'senior') {
        const skillMatch =
          viewerSkills.length === 0 ||
          dSkills.some((s) => viewerSkills.includes(s.toLowerCase())) ||
          viewerSkills.some((vs) => String(d.subject).toLowerCase().includes(vs));
        const sameCollege = viewer.college_id && d.college_id === viewer.college_id;
        if (!skillMatch && !sameCollege && d.status === 'open') {
          return true;
        }
      }

      if (subject && !String(d.subject).toLowerCase().includes(subject)) return false;
      if (semester && d.semester !== semester) return false;
      if (collegeScope === 'my_college' && (!viewer.college_id || d.college_id !== viewer.college_id)) {
        return false;
      }
      if (q) {
        const hay = `${d.title} ${d.body} ${d.subject} ${dSkills.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .map((d) => {
      const answers = db
        .prepare(
          `SELECT a.*, u.full_name as author_name, u.role as author_role, u.college_name as author_college,
                  u.academic_year as author_year, u.department as author_dept,
                  u.verification_status as author_verified, u.reward_points as author_points,
                  u.thank_you_count as author_thank_you_count, u.badges_json as author_badges_json,
                  EXISTS(SELECT 1 FROM saved_answers sa WHERE sa.user_id = ? AND sa.answer_id = a.id) as is_saved
           FROM doubt_answers a
           JOIN users u ON u.id = a.author_id
           WHERE a.doubt_id = ?
           ORDER BY a.is_accepted DESC, a.created_at ASC`
        )
        .all(viewer.id, d.id) as Array<Record<string, unknown>>;

      const enrichedAnswers = answers
        .filter((a) => !isBlockedBetween(viewer.id, String(a.author_id)))
        .map((a) => {
          const reward = db
            .prepare(
              `SELECT r.*, j.full_name as junior_name, s.full_name as senior_name, s.college_name as senior_college
               FROM thank_you_rewards r
               JOIN users j ON j.id = r.junior_id
               JOIN users s ON s.id = r.senior_id
               WHERE r.answer_id = ? LIMIT 1`
            )
            .get(a.id);

          let authorBadges: string[] = [];
          try {
            authorBadges = JSON.parse(String(a.author_badges_json || '[]'));
          } catch {
            authorBadges = [];
          }

          return {
            ...a,
            author_badges: authorBadges,
            author_thank_you_count: Number(a.author_thank_you_count || 0),
            isSaved: Boolean(a.is_saved),
            isAccepted: Boolean(a.is_accepted),
            reward: reward ?? null,
          };
        });

      let skills: string[] = [];
      try {
        skills = JSON.parse(String(d.skills_json || '[]'));
      } catch {
        skills = [];
      }

      return {
        ...d,
        skills,
        answers: enrichedAnswers,
      };
    });

  res.json({ doubts: filtered });
});

academicRouter.post('/doubts', requireAuth, (req: AuthenticatedRequest, res) => {
  const { subject, semester, title, body, skills, scope } = req.body ?? {};
  if (typeof subject !== 'string' || !subject.trim()) {
    res.status(400).json({ error: 'Subject is required.' });
    return;
  }
  if (typeof title !== 'string' || title.trim().length < 5) {
    res.status(400).json({ error: 'Doubt title must be at least 5 characters.' });
    return;
  }
  if (typeof body !== 'string' || body.trim().length < 10) {
    res.status(400).json({ error: 'Please explain your doubt in at least 10 characters.' });
    return;
  }

  const safeSkills = Array.isArray(skills)
    ? skills.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).slice(0, 8)
    : [];
  const validScope = scope === 'my_college' ? 'my_college' : 'all_colleges';
  const id = `dbt_${crypto.randomUUID().slice(0, 10)}`;

  db.prepare(
    `INSERT INTO doubts (id, author_id, college_id, subject, semester, title, body, skills_json, scope, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)`
  ).run(
    id,
    req.user!.id,
    req.user!.college_id,
    subject.trim().slice(0, 80),
    typeof semester === 'string' ? semester.trim().slice(0, 40) : req.user!.semester,
    title.trim().slice(0, 160),
    body.trim().slice(0, 2500),
    JSON.stringify(safeSkills),
    validScope,
    new Date().toISOString()
  );

  const matchedSenior = matchBestSenior(
    subject.trim(),
    title.trim(),
    body.trim(),
    safeSkills,
    req.user!.id
  );

  const created = db.prepare('SELECT * FROM doubts WHERE id = ?').get(id);
  res.status(201).json({ doubt: created, matchedSenior });
});

academicRouter.post('/doubts/:id/auto-answer', requireAuth, async (req: AuthenticatedRequest, res) => {
  const doubt = db
    .prepare('SELECT id, author_id, subject, semester, title, body, skills_json, status, created_at FROM doubts WHERE id = ?')
    .get(req.params.id) as
    | {
        id: string;
        author_id: string;
        subject: string;
        semester: string;
        title: string;
        body: string;
        skills_json: string;
        status: string;
        created_at: string;
      }
    | undefined;

  if (!doubt) {
    res.status(404).json({ error: 'Doubt not found.' });
    return;
  }

  const existingAnswer = db
    .prepare('SELECT id FROM doubt_answers WHERE doubt_id = ? LIMIT 1')
    .get(doubt.id) as { id: string } | undefined;
  if (existingAnswer) {
    res.json({ answer: existingAnswer, alreadyAnswered: true });
    return;
  }

  let skills: string[] = [];
  try {
    skills = JSON.parse(doubt.skills_json || '[]');
  } catch {
    skills = [];
  }

  const matchedSenior = matchBestSenior(doubt.subject, doubt.title, doubt.body, skills, doubt.author_id);
  if (!matchedSenior) {
    res.status(404).json({ error: 'No senior mentor available to match this topic.' });
    return;
  }

  try {
    const answerText = await generateSeniorDoubtAnswer(matchedSenior, {
      subject: doubt.subject,
      semester: doubt.semester,
      title: doubt.title,
      body: doubt.body,
    });

    const answerId = `ans_${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();

    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO doubt_answers (id, doubt_id, author_id, body, response_minutes, is_accepted, created_at)
         VALUES (?, ?, ?, ?, 1, 0, ?)`
      ).run(answerId, doubt.id, matchedSenior.id, answerText.slice(0, 4000), now);

      if (doubt.status === 'open') {
        db.prepare(`UPDATE doubts SET status = 'answered' WHERE id = ?`).run(doubt.id);
      }
    });
    tx();

    const answer = db
      .prepare(
        `SELECT a.*, u.full_name as author_name, u.role as author_role, u.college_name as author_college,
                u.academic_year as author_year, u.department as author_dept,
                u.thank_you_count as author_thank_you_count, u.badges_json as author_badges_json
         FROM doubt_answers a JOIN users u ON u.id = a.author_id WHERE a.id = ?`
      )
      .get(answerId);

    res.status(201).json({ answer, matchedSenior });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to generate senior answer right now.';
    res.status(502).json({ error: message });
  }
});

academicRouter.post('/doubts/:id/answers', requireAuth, (req: AuthenticatedRequest, res) => {
  const { body } = req.body ?? {};
  if (typeof body !== 'string' || body.trim().length < 5) {
    res.status(400).json({ error: 'Answer must be at least 5 characters.' });
    return;
  }

  const doubt = db.prepare('SELECT id, author_id, status, created_at FROM doubts WHERE id = ?').get(req.params.id) as
    | { id: string; author_id: string; status: string; created_at: string }
    | undefined;
  if (!doubt) {
    res.status(404).json({ error: 'Doubt not found.' });
    return;
  }

  if (isBlockedBetween(req.user!.id, doubt.author_id)) {
    res.status(403).json({ error: 'Cannot reply to this post.' });
    return;
  }

  const diffMs = Math.max(0, Date.now() - new Date(doubt.created_at).getTime());
  const responseMinutes = Math.max(1, Math.round(diffMs / 60000));
  const id = `ans_${crypto.randomUUID().slice(0, 10)}`;

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO doubt_answers (id, doubt_id, author_id, body, response_minutes, is_accepted, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?)`
    ).run(id, doubt.id, req.user!.id, body.trim().slice(0, 3000), responseMinutes, new Date().toISOString());

    if (doubt.status === 'open') {
      db.prepare(`UPDATE doubts SET status = 'answered' WHERE id = ?`).run(doubt.id);
    }
  });
  tx();

  const answer = db.prepare('SELECT * FROM doubt_answers WHERE id = ?').get(id);
  res.status(201).json({ answer });
});

academicRouter.post('/answers/:id/save', requireAuth, (req: AuthenticatedRequest, res) => {
  const answer = db.prepare('SELECT id FROM doubt_answers WHERE id = ?').get(req.params.id);
  if (!answer) {
    res.status(404).json({ error: 'Answer not found.' });
    return;
  }

  const existing = db
    .prepare('SELECT id FROM saved_answers WHERE user_id = ? AND answer_id = ?')
    .get(req.user!.id, req.params.id) as { id: string } | undefined;

  if (existing) {
    db.prepare('DELETE FROM saved_answers WHERE id = ?').run(existing.id);
    res.json({ saved: false });
    return;
  }

  const id = `sav_${crypto.randomUUID().slice(0, 10)}`;
  db.prepare('INSERT INTO saved_answers (id, user_id, answer_id, created_at) VALUES (?, ?, ?, ?)').run(
    id,
    req.user!.id,
    req.params.id,
    new Date().toISOString()
  );
  res.json({ saved: true });
});

academicRouter.get('/saved-answers', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT sa.created_at as saved_at, a.id as answer_id, a.body as answer_body, a.response_minutes, a.created_at as answered_at,
              u.full_name as senior_name, u.role as senior_role, u.college_name as senior_college,
              d.id as doubt_id, d.title as doubt_title, d.subject as doubt_subject, d.semester as doubt_semester
       FROM saved_answers sa
       JOIN doubt_answers a ON a.id = sa.answer_id
       JOIN users u ON u.id = a.author_id
       JOIN doubts d ON d.id = a.doubt_id
       WHERE sa.user_id = ?
       ORDER BY sa.created_at DESC`
    )
    .all(req.user!.id);
  res.json({ savedAnswers: rows });
});

academicRouter.post('/rewards/thank-you', requireAuth, (req: AuthenticatedRequest, res) => {
  const junior = req.user!;
  const { answerId, badgeType, includeCertificate, thankNote } = req.body ?? {};
  const resolvedBadge =
    typeof badgeType === 'string' && Object.keys(BADGE_BASE_POINTS).includes(badgeType)
      ? badgeType
      : 'Helpful Senior';

  if (typeof answerId !== 'string' || !answerId) {
    res.status(400).json({ error: 'Answer ID is required.' });
    return;
  }

  const answer = db
    .prepare(
      `SELECT a.id, a.doubt_id, a.author_id as senior_id, a.response_minutes, d.author_id as doubt_author_id, d.subject
       FROM doubt_answers a
       JOIN doubts d ON d.id = a.doubt_id
       WHERE a.id = ?`
    )
    .get(answerId) as
    | {
        id: string;
        doubt_id: string;
        senior_id: string;
        response_minutes: number;
        doubt_author_id: string;
        subject: string;
      }
    | undefined;

  if (!answer) {
    res.status(404).json({ error: 'Answer not found.' });
    return;
  }
  if (answer.doubt_author_id !== junior.id) {
    res.status(403).json({ error: 'Only the student who asked the doubt can send the thank-you reward.' });
    return;
  }
  if (answer.senior_id === junior.id) {
    res.status(400).json({ error: 'You cannot reward your own answer.' });
    return;
  }

  const alreadyRewarded = db
    .prepare('SELECT id, include_certificate FROM thank_you_rewards WHERE answer_id = ?')
    .get(answer.id) as { id: string; include_certificate: number } | undefined;

  const certFlag = includeCertificate === false ? 0 : 1;

  if (alreadyRewarded) {
    if (alreadyRewarded.include_certificate === 0 && certFlag === 1) {
      db.prepare(
        `UPDATE thank_you_rewards
         SET badge_type = ?, include_certificate = 1, thank_note = ?
         WHERE id = ?`
      ).run(
        resolvedBadge,
        typeof thankNote === 'string' ? thankNote.trim().slice(0, 300) : '',
        alreadyRewarded.id
      );
      const updated = db
        .prepare(
          `SELECT r.*, j.full_name as junior_name, j.college_name as junior_college,
                  s.full_name as senior_name, s.college_name as senior_college, s.department as senior_dept,
                  d.title as doubt_title, d.subject as doubt_subject
           FROM thank_you_rewards r
           JOIN users j ON j.id = r.junior_id
           JOIN users s ON s.id = r.senior_id
           LEFT JOIN doubts d ON d.id = r.doubt_id
           WHERE r.id = ?`
        )
        .get(alreadyRewarded.id);
      res.json({ reward: updated });
      return;
    }
    res.status(409).json({ error: 'A thank-you reward has already been sent for this answer.' });
    return;
  }

  const basePoints = BADGE_BASE_POINTS[resolvedBadge];
  const speedBonus = answer.response_minutes <= 30 ? 15 : 0;
  const totalPoints = basePoints + speedBonus;
  const certCode = `PB-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const id = `rwd_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO thank_you_rewards
       (id, certificate_code, doubt_id, answer_id, junior_id, senior_id, badge_type, points_awarded, speed_bonus, include_certificate, thank_note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      certCode,
      answer.doubt_id,
      answer.id,
      junior.id,
      answer.senior_id,
      resolvedBadge,
      totalPoints,
      speedBonus,
      certFlag,
      typeof thankNote === 'string' ? thankNote.trim().slice(0, 300) : '',
      now
    );

    const seniorRow = db.prepare('SELECT badges_json FROM users WHERE id = ?').get(answer.senior_id) as
      | { badges_json: string }
      | undefined;
    let badges: string[] = [];
    try {
      badges = JSON.parse(seniorRow?.badges_json || '[]');
    } catch {
      badges = [];
    }
    if (!badges.includes(resolvedBadge)) {
      badges.push(resolvedBadge);
    }

    db.prepare(
      'UPDATE users SET reward_points = reward_points + ?, thank_you_count = thank_you_count + 1, badges_json = ? WHERE id = ?'
    ).run(totalPoints, JSON.stringify(badges), answer.senior_id);
    db.prepare('UPDATE doubt_answers SET is_accepted = 1 WHERE id = ?').run(answer.id);
    db.prepare(`UPDATE doubts SET status = 'resolved' WHERE id = ?`).run(answer.doubt_id);
  });
  tx();

  const created = db
    .prepare(
      `SELECT r.*, j.full_name as junior_name, j.college_name as junior_college,
              s.full_name as senior_name, s.college_name as senior_college, s.department as senior_dept,
              d.title as doubt_title, d.subject as doubt_subject
       FROM thank_you_rewards r
       JOIN users j ON j.id = r.junior_id
       JOIN users s ON s.id = r.senior_id
       LEFT JOIN doubts d ON d.id = r.doubt_id
       WHERE r.id = ?`
    )
    .get(id);

  res.status(201).json({ reward: created });
});

academicRouter.get('/rewards/my', requireAuth, (req: AuthenticatedRequest, res) => {
  const uid = req.user!.id;
  const received = db
    .prepare(
      `SELECT r.*, j.full_name as junior_name, j.college_name as junior_college,
              s.full_name as senior_name, s.college_name as senior_college, s.department as senior_dept,
              d.title as doubt_title, d.subject as doubt_subject
       FROM thank_you_rewards r
       JOIN users j ON j.id = r.junior_id
       JOIN users s ON s.id = r.senior_id
       LEFT JOIN doubts d ON d.id = r.doubt_id
       WHERE r.senior_id = ?
       ORDER BY r.created_at DESC`
    )
    .all(uid);

  const sent = db
    .prepare(
      `SELECT r.*, j.full_name as junior_name, s.full_name as senior_name, s.college_name as senior_college,
              d.title as doubt_title, d.subject as doubt_subject
       FROM thank_you_rewards r
       JOIN users j ON j.id = r.junior_id
       JOIN users s ON s.id = r.senior_id
       LEFT JOIN doubts d ON d.id = r.doubt_id
       WHERE r.junior_id = ?
       ORDER BY r.created_at DESC`
    )
    .all(uid);

  const leaderboard = db
    .prepare(
      `SELECT u.id, u.full_name, u.college_name, u.department, u.reward_points, u.verification_status,
              COUNT(r.id) as certificates_count
       FROM users u
       LEFT JOIN thank_you_rewards r ON r.senior_id = u.id AND r.include_certificate = 1
       WHERE u.role = 'senior' AND u.reward_points > 0
       GROUP BY u.id
       ORDER BY u.reward_points DESC LIMIT 10`
    )
    .all();

  res.json({ received, sent, leaderboard });
});

academicRouter.get('/study-tips', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT t.*, u.full_name as author_name, u.role as author_role, u.college_name as author_college,
              EXISTS(SELECT 1 FROM study_tip_votes v WHERE v.user_id = ? AND v.tip_id = t.id) as voted
       FROM study_tips t
       JOIN users u ON u.id = t.author_id
       ORDER BY t.helpful_count DESC, t.created_at DESC LIMIT 100`
    )
    .all(req.user!.id) as Array<Record<string, unknown>>;

  const filtered = rows
    .filter((r) => !isBlockedBetween(req.user!.id, String(r.author_id)))
    .map((r) => ({ ...r, voted: Boolean(r.voted) }));
  res.json({ tips: filtered });
});

academicRouter.post('/study-tips', requireAuth, (req: AuthenticatedRequest, res) => {
  const { subject, semester, title, content } = req.body ?? {};
  if (typeof subject !== 'string' || typeof title !== 'string' || typeof content !== 'string') {
    res.status(400).json({ error: 'Subject, title, and tip content are required.' });
    return;
  }
  if (title.trim().length < 4 || content.trim().length < 10) {
    res.status(400).json({ error: 'Please write a clear title and helpful study tip.' });
    return;
  }

  const id = `tip_${crypto.randomUUID().slice(0, 10)}`;
  db.prepare(
    `INSERT INTO study_tips (id, author_id, college_id, subject, semester, title, content, helpful_count, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(
    id,
    req.user!.id,
    req.user!.college_id,
    subject.trim().slice(0, 80),
    typeof semester === 'string' ? semester.trim().slice(0, 40) : '',
    title.trim().slice(0, 140),
    content.trim().slice(0, 2000),
    new Date().toISOString()
  );
  const tip = db.prepare('SELECT * FROM study_tips WHERE id = ?').get(id);
  res.status(201).json({ tip });
});

academicRouter.post('/study-tips/:id/helpful', requireAuth, (req: AuthenticatedRequest, res) => {
  const tip = db.prepare('SELECT id FROM study_tips WHERE id = ?').get(req.params.id);
  if (!tip) {
    res.status(404).json({ error: 'Study tip not found.' });
    return;
  }
  const existing = db
    .prepare('SELECT 1 FROM study_tip_votes WHERE user_id = ? AND tip_id = ?')
    .get(req.user!.id, req.params.id);

  const tx = db.transaction(() => {
    if (existing) {
      db.prepare('DELETE FROM study_tip_votes WHERE user_id = ? AND tip_id = ?').run(
        req.user!.id,
        req.params.id
      );
      db.prepare('UPDATE study_tips SET helpful_count = MAX(0, helpful_count - 1) WHERE id = ?').run(
        req.params.id
      );
    } else {
      db.prepare('INSERT INTO study_tip_votes (user_id, tip_id) VALUES (?, ?)').run(
        req.user!.id,
        req.params.id
      );
      db.prepare('UPDATE study_tips SET helpful_count = helpful_count + 1 WHERE id = ?').run(req.params.id);
    }
  });
  tx();
  res.json({ voted: !existing });
});

academicRouter.get('/skill-swaps', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT sw.*, u.full_name as author_name, u.role as author_role, u.college_name as author_college,
              m.full_name as matched_with_name
       FROM skill_swaps sw
       JOIN users u ON u.id = sw.author_id
       LEFT JOIN users m ON m.id = sw.matched_with_id
       ORDER BY sw.created_at DESC LIMIT 100`
    )
    .all() as Array<Record<string, unknown>>;
  const filtered = rows.filter((r) => !isBlockedBetween(req.user!.id, String(r.author_id)));
  res.json({ swaps: filtered });
});

academicRouter.post('/skill-swaps', requireAuth, (req: AuthenticatedRequest, res) => {
  const { offerSkill, wantSkill, description } = req.body ?? {};
  if (typeof offerSkill !== 'string' || typeof wantSkill !== 'string' || !offerSkill.trim() || !wantSkill.trim()) {
    res.status(400).json({ error: 'Both offered skill and wanted skill are required.' });
    return;
  }
  const id = `swp_${crypto.randomUUID().slice(0, 10)}`;
  db.prepare(
    `INSERT INTO skill_swaps (id, author_id, college_id, offer_skill, want_skill, description, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'open', ?)`
  ).run(
    id,
    req.user!.id,
    req.user!.college_id,
    offerSkill.trim().slice(0, 60),
    wantSkill.trim().slice(0, 60),
    typeof description === 'string' ? description.trim().slice(0, 600) : '',
    new Date().toISOString()
  );
  const swap = db.prepare('SELECT * FROM skill_swaps WHERE id = ?').get(id);
  res.status(201).json({ swap });
});

academicRouter.post('/skill-swaps/:id/match', requireAuth, (req: AuthenticatedRequest, res) => {
  const swap = db.prepare('SELECT * FROM skill_swaps WHERE id = ?').get(req.params.id) as
    | { id: string; author_id: string; status: string }
    | undefined;
  if (!swap) {
    res.status(404).json({ error: 'Skill swap not found.' });
    return;
  }
  if (swap.author_id === req.user!.id) {
    res.status(400).json({ error: 'Cannot match with your own listing.' });
    return;
  }
  if (swap.status !== 'open') {
    res.status(409).json({ error: 'This skill swap is already matched.' });
    return;
  }

  db.prepare(`UPDATE skill_swaps SET status = 'matched', matched_with_id = ? WHERE id = ?`).run(
    req.user!.id,
    swap.id
  );
  res.json({ status: 'matched' });
});
