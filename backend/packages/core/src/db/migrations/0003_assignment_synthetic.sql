-- 0003: mark assignments created for load testing as `synthetic`. The worker
-- routes synthetic submissions to the mock model instead of the real (paid)
-- one, so a load test can run against the live instance for $0 without
-- disturbing real grading. Defaults false, so all real assignments are unaffected.

ALTER TABLE assignment ADD COLUMN synthetic boolean NOT NULL DEFAULT false;
