# Workshop Account Print Room

1. Apply `web-hq/database/019-lab-print-queue.sql` in **Web HQ Test** before deploying the updated `studio-foundation` preview. The existing `WEB_HQ_LAB_ACCOUNTS=1` flag enables the queue.
2. Sign in as a student, open a model in 3D Lab and save a named copy to your account. Select that copy in **My Workshop models** and choose **Send saved model to Print Room**.
3. Sign in as the assigned teacher and open **Workshop Account Print Room** on the 3D Lab start screen. Select the classroom, download the STL and inspect it in the slicer. **Mark printed** after printing. A test job can be marked printed without running a printer.
4. Check that a teacher outside that class cannot access its queue. Use **3D Lab → Print** in classroom settings to control student requests.

The queue refers to the saved copy, so edits made after saving require a new copy if they should be printed. Detached geometry is blocked using the existing 3D Lab connectivity check. The STL is generated in the teacher's browser from the saved copy using the existing exporter. Each copy can be queued once. Printing and project-code jobs continue in their existing queues.
