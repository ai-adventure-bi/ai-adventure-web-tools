# TopBot account saves preview

This slice adds private account saves and reopening in TopBot. Saving stores the editable design and filament choice. Students can send a selected saved design to the account print queue separately. The existing Print Room continues to handle legacy jobs.

1. Apply `web-hq/database/014-topbot-designs.sql` to the same **test** Supabase project used for the Studio preview. For a fresh database use the consolidated `supabase-studio.sql`.
2. Set `WEB_HQ_TOPBOT_ACCOUNTS=1` in Vercel for **Preview**, scoped to the branch containing this change. Use the existing test-only `WEB_HQ_DATABASE_URL`. Redeploy the preview.
3. In the preview, sign in as a student at `/web-hq/` and open `/topbot/` on the same host. Save a named design and reopen it under **My saved tops**. Both tools use the Web HQ session through the Web HQ API path. The root cookie flag is optional for this flow.
4. As an assigned teacher, disable TopBot for that student's classroom. Confirm the student is denied and a student in another classroom can save. Re-enable TopBot and disable only **Save** to check that previously saved designs can still be opened.
5. In a signed-out window, confirm that TopBot still designs and exports locally. The old public code-based submit and load routes return HTTP 410 in account mode. Existing legacy records stay available inside the existing staff Print Room.

The flag switches public cloud saving and loading together at the deployment level. Leave it unset in production while legacy class-code workflows are still needed. Turning it off restores the legacy student workflow for that deployment and retains the private account designs in the database.

## Account print queue

Apply `web-hq/database/015-topbot-print-queue.sql` to **Web HQ Test** before deploying this version to the account-mode preview. The existing preview flag also enables the queue. Fresh installations get both migrations through the consolidated schema.

Sign in to Web HQ on the preview as a test student. In TopBot select a saved design and choose **Send saved top to print**. Each saved copy has one request. The print permission can be switched off independently of saving.

Sign in as an assigned teacher, open TopBot, and expand **Account Print Room**. Pick a classroom, download the requested STL, and mark it printed after printing. A central admin can access every classroom. The legacy Print Room still uses its own login and queue. Account requests use a separate view and currently export one STL at a time.
