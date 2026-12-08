# Workshop account saves

1. Apply `web-hq/database/016-lab-account-projects.sql` to **Web HQ Test**.
2. Set `WEB_HQ_LAB_ACCOUNTS=1` in Vercel for **Preview**, scoped to `studio-foundation`. Redeploy the branch and keep its Web HQ database connection pointed at **Web HQ Test**.
3. Sign in to Web HQ as a test student, then open `/3d-lab/` on the same preview domain. Choose **Open Workshop account models** and add shapes, or import a 3D model from the start screen.
4. Expand **My Workshop models**. Save a named copy, change the scene, and reopen the saved copy. Turn off **3D Lab → Save** for this student's classroom and confirm that new saves are blocked while reopening still works.
5. Turn off **3D Lab → Available** and check that account saves and reopening are both blocked for that class. A student in a second class should still be able to save.

Account saves store compressed editable Workshop scenes in Web HQ Postgres. Each save creates a named copy. The existing project-code image, generation, teacher approval and Print Room workflow runs separately. Device editing and exports work without an account.
