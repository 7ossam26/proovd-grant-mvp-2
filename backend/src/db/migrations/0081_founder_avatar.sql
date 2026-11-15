-- The Founder's profile picture, chosen on the step before Your details: one
-- of Proovd's illustrated avatars (`preset:NN`) or their own photo, resized in
-- the browser and held as a small data URL. Nullable: nobody has to pick one.
ALTER TABLE "founder_claim_profiles" ADD COLUMN "avatar" text;
