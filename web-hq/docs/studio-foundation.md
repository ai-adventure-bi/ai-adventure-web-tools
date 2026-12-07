# Studio Phase 1 foundation

This patch applies from the AI Adventure Web Tools repository root. Apply it against the source audited at `Y:/Codex/coding-ide/class-site-studio`, or compare it with the equivalent `web-hq/` tree in the hub before applying. Use a staging database and confirm the app builds there. For an existing Postgres installation, the additive migration is `database/013-studio-policy.sql`. Fresh installations include the table in `database/supabase-studio.sql`. The SQLite launcher applies `drizzle/0013_studio_policy.sql` automatically.

## Classroom and global access

The existing teacher classroom picker opens the selected classroom's tool controls. The global tools tab is available to central admins. Classroom settings store an immutable audit row per revision. The scope and revision constraint rejects conflicting teacher saves. The audit table records actor ID, class, time and full settings, with previous revisions retained.

- `GET /api/studio/policy/:classId` reads a class policy (assigned staff, central admins or a student in that class). `POST` takes `{revision, rules, session}` and requires assigned staff or a central admin.
- `GET/POST /api/studio/policy` manages the global policy and requires central admin.
- Absence of a policy keeps existing access. A closed or expired class session blocks AI and publish in Web HQ while editing remains available. A tool-level disable restricts authenticated student access. Staff retain access for managing and reviewing work.
- Web HQ enforces its own settings at the API. The other tool entries are reserved for their integration phases. The existing public leaderboard is a separate route and retains its existing access.
- `requireStudentCapability` expects a server-authenticated actor. It derives the class from the actor and evaluates the global and class policy. Each tool must still verify resource ownership, instructor scope and approval. Paid reservation needs its own transaction-time policy recheck when Tripo is migrated.

## Session and Vault interfaces

`studioSession(request, db)` verifies either the root-scoped `adventure_session` or the existing `studio_session` against the same active users and sessions. Its result is server-only. To start issuing the root cookie in preview, set `WEB_HQ_SHARED_SESSION=1` in the Web HQ preview environment. Turn it on only after reviewing all same-origin routes and generated-code isolation. Login IDs, stored session digests and Vault references continue to use Web HQ data. Logout revokes both presented Studio session tokens so an old cookie cannot restore a previous login.

The Vault RPC caller is shared server-side. Web HQ keeps the existing assignment UI and stored account references. Provider validation, centralised revocation, per-tool conversation ownership and additional tool adapters still need separate integration.

## Follow-on work

The audit specifies the creation index, approval version references, Tripo ledger and ML model/runtime contracts. Implement those with their first tool consumers, then enforce class policy on every relevant legacy and new route. No production migration or deployment was run for this change.
