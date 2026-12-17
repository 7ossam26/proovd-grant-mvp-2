CREATE TABLE pilot_reviews (
 id uuid PRIMARY KEY, campaign_id uuid NOT NULL REFERENCES pilot_campaigns(id),
 reviewer text NOT NULL REFERENCES "user"(id), method text NOT NULL,
 secret text, expires_at timestamptz NOT NULL, closed_at timestamptz,
 CHECK(closed_at IS NULL OR secret IS NULL)
);
CREATE INDEX pilot_review_owner ON pilot_reviews(reviewer,campaign_id);
CREATE TABLE pilot_bookings (
 id uuid PRIMARY KEY, campaign_id uuid NOT NULL REFERENCES pilot_campaigns(id),
 kind text NOT NULL CHECK(kind IN ('interview','demo')), slot timestamptz NOT NULL,
 status text NOT NULL CHECK(status IN ('booked','rescheduled','canceled','failed','complete')),
 reviewer text NOT NULL, service text NOT NULL
);
CREATE UNIQUE INDEX pilot_calendar ON pilot_bookings(reviewer,slot) WHERE status='booked';
GRANT SELECT,INSERT,UPDATE ON pilot_reviews,pilot_bookings TO proovd_app;
