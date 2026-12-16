# 3D Lab account image review

Apply `web-hq/database/017-lab-image-reviews.sql` in **Web HQ Test** before deploying the updated `studio-foundation` preview. The existing `WEB_HQ_LAB_ACCOUNTS=1` setting enables this flow.

On the same preview domain, sign in to Web HQ as a test student and open 3D Lab. Expand **Account image review**, choose a PNG, JPEG or WebP up to 2 MB, give it a name, and send it to the teacher. Each submission stores its own private image. Any replacement is a separate submission with a new review.

Sign in as the assigned teacher, return to 3D Lab and open **Account image review**. Select the classroom, review the image, and choose **Approve** or **Reject**. Switch back to the student and refresh the list to verify the decision. A teacher outside that classroom should have no access to the list or image. The **Image** capability in classroom settings controls new submissions.

This flow ends at the review decision. Tripo generation and the project-code workflow continue through their existing controls.
