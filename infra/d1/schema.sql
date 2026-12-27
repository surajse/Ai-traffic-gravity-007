-- AI Traffic Gravity (aitrafficgravity.com)
-- Cloudflare D1 Schema: hourly_ai_traffic
-- Protects the 100,000 writes/day free-tier cap by aggregating bot hits into hourly rollups.
-- Raw NDJSON event batches are archived to Cloudflare R2 ($0 egress), never inserted 1 row per hit here.

CREATE TABLE IF NOT EXISTS hourly_ai_traffic (
  domain_id TEXT NOT NULL,
  hour_bucket TEXT NOT NULL,             -- UTC ISO-8601 truncated to hour: '2026-12-27T20:00:00Z'
  actor_type TEXT NOT NULL
    CHECK (actor_type IN ('crawler', 'human_referral')),
  engine TEXT NOT NULL
    CHECK (engine IN ('openai', 'anthropic', 'perplexity', 'google_ai', 'apple', 'meta', 'other')),
  bot_verified INTEGER NOT NULL DEFAULT 0
    CHECK (bot_verified IN (0, 1)),      -- 1 = verified IP/rDNS/Ed25519, 0 = UA-only
  path TEXT NOT NULL,
  status_class TEXT NOT NULL
    CHECK (status_class IN ('2xx', '3xx', '4xx', '5xx', '402')),
  hit_count INTEGER NOT NULL DEFAULT 0
    CHECK (hit_count >= 0),
  total_latency_ms INTEGER NOT NULL DEFAULT 0
    CHECK (total_latency_ms >= 0),
  PRIMARY KEY (domain_id, hour_bucket, actor_type, engine, bot_verified, path, status_class)
);

-- Required composite index for dashboard telemetry reads (enforces index scan, protects 5M reads/day cap)
CREATE INDEX IF NOT EXISTS idx_hourly_domain_bucket
  ON hourly_ai_traffic(domain_id, hour_bucket DESC);

-- Reference Upsert Statement (executed by infra/edge-worker/worker.ts inside ctx.waitUntil()):
-- Compacts output from aggregateIntoHourlyRollups() in lib/bot-registry.ts.
--
-- INSERT INTO hourly_ai_traffic (
--   domain_id,
--   hour_bucket,
--   actor_type,
--   engine,
--   bot_verified,
--   path,
--   status_class,
--   hit_count,
--   total_latency_ms
-- ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
-- ON CONFLICT (domain_id, hour_bucket, actor_type, engine, bot_verified, path, status_class)
-- DO UPDATE SET
--   hit_count = hourly_ai_traffic.hit_count + excluded.hit_count,
--   total_latency_ms = hourly_ai_traffic.total_latency_ms + excluded.total_latency_ms;

-- Reference Dashboard Query (must use idx_hourly_domain_bucket under EXPLAIN QUERY PLAN):
--
-- SELECT
--   hour_bucket,
--   actor_type,
--   engine,
--   bot_verified,
--   status_class,
--   SUM(hit_count) AS hits,
--   SUM(total_latency_ms) AS total_latency_ms
-- FROM hourly_ai_traffic
-- WHERE domain_id = ?
--   AND hour_bucket >= ?
-- GROUP BY hour_bucket, actor_type, engine, bot_verified, status_class
-- ORDER BY hour_bucket DESC;
