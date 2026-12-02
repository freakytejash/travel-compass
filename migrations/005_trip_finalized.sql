-- A one-time confirmation after the customer finalizes a plan, separate from timed briefings.
ALTER TABLE notifications DROP CONSTRAINT notifications_kind_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_kind_check CHECK (kind IN ('pretrip_briefing','daily_schedule','phone_verification','trip_finalized'));
