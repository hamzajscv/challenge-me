-- CHALLENGE ME — initial schema.
-- Compatible with PostgreSQL 14+ and the embedded PGlite (Postgres WASM) driver.
-- All statements are idempotent so migrations can be replayed safely.

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL,
  username_lower text NOT NULL UNIQUE,
  email text NOT NULL,
  email_lower text NOT NULL UNIQUE,
  display_name text NOT NULL,
  password_hash text NOT NULL,
  avatar_url text,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','deleted')),
  bio text NOT NULL DEFAULT '',
  country text NOT NULL DEFAULT '',
  locale text NOT NULL DEFAULT 'en',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_active_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_refresh_user ON refresh_tokens(user_id);

CREATE TABLE IF NOT EXISTS categories (
  id text PRIMARY KEY,
  name text NOT NULL,
  name_fr text,
  name_ar text,
  description text NOT NULL DEFAULT '',
  icon text NOT NULL DEFAULT 'sparkles',
  sort_order integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS subcategories (
  id text PRIMARY KEY,
  category_id text NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  name text NOT NULL,
  name_fr text,
  name_ar text,
  sort_order integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true
);
CREATE INDEX IF NOT EXISTS idx_subcategories_category ON subcategories(category_id);

CREATE TABLE IF NOT EXISTS challenge_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id text NOT NULL REFERENCES categories(id),
  subcategory_id text REFERENCES subcategories(id),
  title_pattern text NOT NULL,
  objective text NOT NULL,
  instructions text NOT NULL,
  constraints jsonb NOT NULL DEFAULT '[]'::jsonb,
  evaluation jsonb NOT NULL DEFAULT '[]'::jsonb,
  base_difficulty integer NOT NULL DEFAULT 2 CHECK (base_difficulty BETWEEN 1 AND 5),
  submission_type text NOT NULL,
  creative_direction jsonb NOT NULL DEFAULT '[]'::jsonb,
  active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id text NOT NULL REFERENCES categories(id),
  subcategory_id text REFERENCES subcategories(id),
  template_id uuid REFERENCES challenge_templates(id),
  title text NOT NULL,
  title_normalized text NOT NULL,
  description text NOT NULL,
  instructions text NOT NULL,
  objective text NOT NULL DEFAULT '',
  scenario text NOT NULL DEFAULT '',
  constraints jsonb NOT NULL DEFAULT '[]'::jsonb,
  difficulty integer NOT NULL DEFAULT 2 CHECK (difficulty BETWEEN 1 AND 5),
  base_points integer NOT NULL DEFAULT 50 CHECK (base_points >= 0),
  submission_type text NOT NULL CHECK (submission_type IN ('quiz','text','image','video','file','structured')),
  submission_spec jsonb NOT NULL DEFAULT '{}'::jsonb,
  scoring_rules jsonb NOT NULL DEFAULT '{}'::jsonb,
  evaluation_criteria jsonb NOT NULL DEFAULT '[]'::jsonb,
  tags jsonb NOT NULL DEFAULT '[]'::jsonb,
  semantic_fingerprint text NOT NULL,
  concept_key text NOT NULL,
  fingerprint_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  language text NOT NULL DEFAULT 'en',
  translation_group uuid,
  source text NOT NULL DEFAULT 'curated' CHECK (source IN ('curated','generated','admin')),
  version integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived','review')),
  visible_from timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_challenges_discovery ON challenges(status, category_id, visible_from);
CREATE INDEX IF NOT EXISTS idx_challenges_fingerprint ON challenges(semantic_fingerprint);
CREATE INDEX IF NOT EXISTS idx_challenges_concept ON challenges(concept_key);
CREATE INDEX IF NOT EXISTS idx_challenges_expiry ON challenges(expires_at);

CREATE TABLE IF NOT EXISTS challenge_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id uuid NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  version integer NOT NULL,
  snapshot jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(challenge_id, version)
);

CREATE TABLE IF NOT EXISTS challenge_fingerprints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id uuid NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  semantic_fingerprint text NOT NULL,
  title_normalized text NOT NULL,
  instructions_normalized text NOT NULL,
  concept_key text NOT NULL,
  tokens jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_fp_title ON challenge_fingerprints(title_normalized);
CREATE INDEX IF NOT EXISTS idx_fp_concept ON challenge_fingerprints(concept_key);

CREATE TABLE IF NOT EXISTS user_challenge_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  challenge_id uuid NOT NULL REFERENCES challenges(id),
  event text NOT NULL CHECK (event IN ('shown','opened','started','submitted','completed','skipped','expired')),
  competition_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, challenge_id, event)
);
CREATE INDEX IF NOT EXISTS idx_history_user_challenge ON user_challenge_history(user_id, challenge_id);
CREATE INDEX IF NOT EXISTS idx_history_user_event ON user_challenge_history(user_id, event, created_at DESC);

CREATE TABLE IF NOT EXISTS competitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('daily','weekly','monthly','event')),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming','active','finalizing','finalized','cancelled')),
  scoring_rules jsonb NOT NULL DEFAULT '{}'::jsonb,
  eligible_categories jsonb NOT NULL DEFAULT '[]'::jsonb,
  tie_break_rules jsonb NOT NULL DEFAULT '["completions","earlier_completion"]'::jsonb,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  finalized_at timestamptz,
  CHECK (ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS idx_competitions_status ON competitions(status, starts_at, ends_at);

CREATE TABLE IF NOT EXISTS competition_challenges (
  competition_id uuid NOT NULL REFERENCES competitions(id) ON DELETE CASCADE,
  challenge_id uuid NOT NULL REFERENCES challenges(id),
  PRIMARY KEY (competition_id, challenge_id)
);

CREATE TABLE IF NOT EXISTS competition_participants (
  competition_id uuid NOT NULL REFERENCES competitions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (competition_id, user_id)
);

CREATE TABLE IF NOT EXISTS participations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  challenge_id uuid NOT NULL REFERENCES challenges(id),
  competition_id uuid REFERENCES competitions(id),
  status text NOT NULL DEFAULT 'started' CHECK (status IN ('started','submitted','completed','skipped','expired')),
  progress jsonb NOT NULL DEFAULT '{}'::jsonb,
  started_at timestamptz NOT NULL DEFAULT now(),
  submitted_at timestamptz,
  completed_at timestamptz,
  score numeric,
  points_awarded integer NOT NULL DEFAULT 0,
  UNIQUE(user_id, challenge_id)
);
CREATE INDEX IF NOT EXISTS idx_participations_user ON participations(user_id, started_at DESC);

CREATE TABLE IF NOT EXISTS submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  challenge_id uuid NOT NULL REFERENCES challenges(id),
  competition_id uuid REFERENCES competitions(id),
  attempt integer NOT NULL DEFAULT 1,
  kind text NOT NULL CHECK (kind IN ('quiz','text','file','structured')),
  content jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','evaluated','rejected')),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  score numeric,
  evaluation jsonb,
  hidden boolean NOT NULL DEFAULT false,
  UNIQUE(user_id, challenge_id, attempt)
);
CREATE INDEX IF NOT EXISTS idx_submissions_user ON submissions(user_id, submitted_at DESC);

CREATE TABLE IF NOT EXISTS submission_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid REFERENCES submissions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  mime_type text NOT NULL,
  size_bytes integer NOT NULL,
  status text NOT NULL DEFAULT 'uploaded' CHECK (status IN ('pending','uploaded','failed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL UNIQUE REFERENCES submissions(id) ON DELETE CASCADE,
  evaluator text NOT NULL,
  score numeric NOT NULL,
  breakdown jsonb NOT NULL DEFAULT '{}'::jsonb,
  passed boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS point_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount integer NOT NULL,
  reason text NOT NULL,
  reference_type text NOT NULL,
  reference_id text NOT NULL,
  idempotency_key text NOT NULL UNIQUE,
  competition_id uuid REFERENCES competitions(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_points_user_time ON point_transactions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_points_competition ON point_transactions(competition_id, user_id);

CREATE TABLE IF NOT EXISTS leaderboard_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  competition_id uuid NOT NULL UNIQUE REFERENCES competitions(id) ON DELETE CASCADE,
  period text NOT NULL,
  entries jsonb NOT NULL,
  computed_at timestamptz NOT NULL DEFAULT now(),
  frozen boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS achievements (
  id text PRIMARY KEY,
  name text NOT NULL,
  name_fr text,
  name_ar text,
  description text NOT NULL,
  icon text NOT NULL,
  criteria jsonb NOT NULL,
  reward_points integer NOT NULL DEFAULT 0,
  visibility text NOT NULL DEFAULT 'public',
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS user_achievements (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  achievement_id text NOT NULL REFERENCES achievements(id),
  unlocked_at timestamptz NOT NULL DEFAULT now(),
  points_transaction_id uuid REFERENCES point_transactions(id),
  PRIMARY KEY (user_id, achievement_id)
);

CREATE TABLE IF NOT EXISTS reward_competitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  competition_id uuid NOT NULL UNIQUE REFERENCES competitions(id),
  title text NOT NULL,
  total_budget_minor integer NOT NULL CHECK (total_budget_minor > 0),
  currency text NOT NULL DEFAULT 'MAD',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','approved','paid','cancelled')),
  rules text NOT NULL DEFAULT '',
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  approved_at timestamptz
);

CREATE TABLE IF NOT EXISTS reward_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reward_competition_id uuid NOT NULL REFERENCES reward_competitions(id) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position > 0),
  amount_minor integer NOT NULL CHECK (amount_minor > 0),
  UNIQUE(reward_competition_id, position)
);

CREATE TABLE IF NOT EXISTS reward_awards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reward_competition_id uuid NOT NULL REFERENCES reward_competitions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id),
  position integer NOT NULL,
  amount_minor integer NOT NULL,
  status text NOT NULL DEFAULT 'announced' CHECK (status IN ('announced','approved','paid')),
  approved_by uuid REFERENCES users(id),
  approved_at timestamptz,
  paid_at timestamptz,
  payment_record_id uuid,
  UNIQUE(reward_competition_id, position),
  UNIQUE(reward_competition_id, user_id)
);

CREATE TABLE IF NOT EXISTS payment_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reward_award_id uuid NOT NULL UNIQUE REFERENCES reward_awards(id),
  amount_minor integer NOT NULL,
  currency text NOT NULL,
  method text NOT NULL DEFAULT 'manual' CHECK (method IN ('manual','provider')),
  reference text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'recorded' CHECK (status IN ('recorded','paid')),
  note text NOT NULL DEFAULT '',
  recorded_by uuid NOT NULL REFERENCES users(id),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  in_app_enabled boolean NOT NULL DEFAULT true,
  push_enabled boolean NOT NULL DEFAULT false,
  email_enabled boolean NOT NULL DEFAULT false,
  types jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS user_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type text NOT NULL CHECK (target_type IN ('user','submission','challenge')),
  target_id text NOT NULL,
  reason text NOT NULL,
  details text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','resolved','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolver_id uuid REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS moderation_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid REFERENCES user_reports(id),
  actor_id uuid NOT NULL REFERENCES users(id),
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS platform_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_by uuid REFERENCES users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL REFERENCES users(id),
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL DEFAULT '',
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_actor_time ON admin_audit_log(actor_id, created_at DESC);

CREATE TABLE IF NOT EXISTS analytics_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  event text NOT NULL,
  target_type text,
  target_id text,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_analytics_event_time ON analytics_events(event, created_at DESC);

-- Challenge visual content. Idempotent so migrations can be replayed safely.
ALTER TABLE challenges ADD COLUMN IF NOT EXISTS cover_image_url text;
ALTER TABLE challenges ADD COLUMN IF NOT EXISTS reference_images jsonb NOT NULL DEFAULT '[]'::jsonb;
