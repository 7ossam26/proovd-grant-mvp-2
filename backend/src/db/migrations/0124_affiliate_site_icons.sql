-- The icons of an affiliate's links, kept with the affiliate (2026-12-03, the owner: "any custom favicons load
-- whenever the user reload again from the beginning I want it to get pulled once when the admin loads and adds this
-- affiliate and for it to be saved with the affiliate").
--
-- A link that draws its site's own icon (a website, a course, a community, a newsletter) had it fetched from the site
-- every time a Founder's page drew it. Now it is fetched once, when Admin adds the affiliate or saves what they show
-- (and, for an affiliate added before this, the first time a Founder sees them), made small, and kept here: an object
-- from each link's address to its icon as a data URL, or null where the site has none. A link already in it is never
-- fetched again.
ALTER TABLE "affiliate_prospects" ADD COLUMN "site_icons" jsonb;
