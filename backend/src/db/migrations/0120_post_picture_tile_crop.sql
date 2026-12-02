-- How a post's picture is framed in Active posts, apart from Live Posts (2026-12-02, the owner: "its not in the correct
-- aspect ratio for the dashboard also add a crop editor in the admin for both layouts").
--
-- Live Posts draws a post's picture in its own card (a written post's across a wide band at the card's foot), Active
-- posts in a narrower frame (a written post's in a tall strip at the card's right), so one framing cannot suit both.
-- `still_crop` (0119) stays Live Posts' framing; `still_crop_tile` is Active posts', { fit, x, y, zoom } as the other
-- is. Null is the picture's middle, filling its frame. Set by the affiliate as they hand the post in and by Admin after.
-- No part of the §17 record, and not one of the columns the submission's trigger keeps as they were handed in (0020).
ALTER TABLE "creator_post_submissions" ADD COLUMN "still_crop_tile" jsonb;
