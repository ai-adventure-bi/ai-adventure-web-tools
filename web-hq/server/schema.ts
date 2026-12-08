import { sqliteTable, text, integer, uniqueIndex, index, primaryKey } from 'drizzle-orm/sqlite-core';
export const classes = sqliteTable('classes', {id:text('id').primaryKey(),name:text('name').notNull(),slug:text('slug').notNull().unique(),teacher:text('teacher').notNull(),schoolId:text('school_id'),shared:integer('shared').notNull().default(0),description:text('description').notNull().default(''),created:integer('created').notNull()});
export const users = sqliteTable('users', {id:text('id').primaryKey(),username:text('username').notNull().unique(),name:text('name').notNull(),password:text('password').notNull(),role:text('role').notNull(),classId:text('class_id'),permanentId:text('permanent_id').notNull().unique(),vaultId:text('vault_id').notNull(),keySaved:integer('key_saved').notNull().default(0),disabled:integer('disabled').notNull().default(0)});
export const sessions = sqliteTable('sessions', {token:text('token').primaryKey(),userId:text('user_id').notNull(),expires:integer('expires').notNull()});
export const projects = sqliteTable('projects', {id:text('id').primaryKey(),owner:text('owner').notNull(),classId:text('class_id').notNull(),slug:text('slug').notNull(),title:text('title').notNull(),description:text('description').notNull().default(''),source:text('source').notNull(),css:text('css').notNull().default(''),kind:text('kind').notNull().default('jsx'),revision:integer('revision').notNull().default(0),updated:integer('updated').notNull(),publishedId:text('published_id'),pendingReviewId:text('pending_review_id'),mediaRevision:integer('media_revision').notNull().default(0),shareExternal:integer('share_external').notNull().default(0),trashed:integer('trashed').notNull().default(0),colour:text('colour').notNull().default('lavender')},t=>[uniqueIndex('class_slug').on(t.classId,t.slug)]);
export const versions = sqliteTable('versions', {id:text('id').primaryKey(),projectId:text('project_id').notNull(),source:text('source').notNull(),css:text('css').notNull(),kind:text('kind').notNull(),title:text('title').notNull(),description:text('description').notNull(),revision:integer('revision').notNull(),created:integer('created').notNull(),label:text('label').notNull(),published:integer('published').notNull().default(0),origin:text('origin').notNull().default(''),beforeSource:text('before_source').notNull().default(''),teaching:text('teaching').notNull().default('[]'),request:text('request').notNull().default(''),thumbnail:text('thumbnail').notNull().default('')});
export const limits = sqliteTable('limits', {key:text('key').primaryKey(),count:integer('count').notNull(),expires:integer('expires').notNull()});
export const media = sqliteTable('media', {id:text('id').primaryKey(),projectId:text('project_id').notNull(),name:text('name').notNull(),mime:text('mime').notNull(),size:integer('size').notNull(),dataUrl:text('data_url').notNull(),approved:integer('approved').notNull().default(1),created:integer('created').notNull()});

export const schools = sqliteTable('schools', {id:text('id').primaryKey(),name:text('name').notNull(),slug:text('slug').notNull().unique(),description:text('description').notNull().default(''),shared:integer('shared').notNull().default(0),created:integer('created').notNull()});

export const classTeachers = sqliteTable('class_teachers', {classId:text('class_id').notNull(),userId:text('user_id').notNull()},t=>[uniqueIndex('class_teachers_pair').on(t.classId,t.userId)]);

export const addresses = sqliteTable('addresses',{classId:text('class_id').notNull(),slug:text('slug').notNull(),projectId:text('project_id').notNull()},t=>[uniqueIndex('addresses_pair').on(t.classId,t.slug)]);
export const boards = sqliteTable('boards',{projectId:text('project_id').primaryKey(),enabled:integer('enabled').notNull().default(0)});
export const scores = sqliteTable('scores',{id:text('id').primaryKey(),projectId:text('project_id').notNull(),name:text('name').notNull(),score:integer('score').notNull(),created:integer('created').notNull()});

export const questions = sqliteTable('questions',{id:text('id').primaryKey(),projectId:text('project_id').notNull(),question:text('question').notNull(),answer:text('answer').notNull(),created:integer('created').notNull()});

export const gameSaves=sqliteTable('game_saves',{projectId:text('project_id').notNull(),userId:text('user_id').notNull(),state:text('state').notNull(),revision:integer('revision').notNull().default(1),updated:integer('updated').notNull()},t=>[uniqueIndex('game_save_player').on(t.projectId,t.userId)]);

export const publishReviews=sqliteTable('publish_reviews',{id:text('id').primaryKey(),projectId:text('project_id').notNull(),versionId:text('version_id').notNull(),requestedBy:text('requested_by').notNull(),created:integer('created').notNull(),status:text('status').notNull().default('pending'),reviewedBy:text('reviewed_by'),reviewedAt:integer('reviewed_at'),note:text('note').notNull().default('')},t=>[index('publish_review_queue').on(t.status,t.created)]);

export const topbotDesigns = sqliteTable('topbot_designs', {
  id: text('id').notNull(),
  ownerId: text('owner_id').notNull().references(() => users.id),
  classId: text('class_id').notNull().references(() => classes.id),
  title: text('title').notNull(),
  filament: text('filament').notNull(),
  recipe: text('recipe').notNull(),
  created: integer('created').notNull(),
  queuedAt: integer('queued_at'),
  printedAt: integer('printed_at'),
  printedBy: text('printed_by')
}, table => [
  primaryKey({columns: [table.ownerId, table.id]}),
  index('topbot_designs_by_owner_class').on(table.ownerId, table.classId, table.created, table.id),
  index('topbot_designs_by_class_queue').on(table.classId, table.queuedAt, table.ownerId, table.id)
]);

export const labAccountProjects = sqliteTable('lab_account_projects', {
  ownerId: text('owner_id').notNull().references(() => users.id),
  id: text('id').notNull(),
  classId: text('class_id').notNull().references(() => classes.id),
  title: text('title').notNull(),
  packed: text('packed').notNull(),
  created: integer('created').notNull(),
  queuedAt: integer('queued_at'),
  printedAt: integer('printed_at'),
  printedBy: text('printed_by').references(() => users.id)
}, table => [
  primaryKey({columns: [table.ownerId, table.id]}),
  index('lab_account_projects_listing').on(table.ownerId, table.classId, table.created, table.id),
  index('lab_account_projects_queue').on(table.classId,table.queuedAt,table.ownerId,table.id)
]);

export const labImageReviews = sqliteTable('lab_image_reviews', {
  id: text('id').notNull().primaryKey(),
  ownerId: text('owner_id').notNull().references(() => users.id),
  classId: text('class_id').notNull().references(() => classes.id),
  title: text('title').notNull(),
  mime: text('mime').notNull(),
  dataUrl: text('data_url').notNull(),
  status: text('status').notNull(),
  created: integer('created').notNull(),
  reviewedAt: integer('reviewed_at'),
  reviewedBy: text('reviewed_by').references(() => users.id)
}, table => [
  index('lab_image_reviews_by_class').on(table.classId,table.created,table.id),
  index('lab_image_reviews_by_owner').on(table.ownerId,table.classId,table.created,table.id)
]);

export const labGenerationCredits = sqliteTable('lab_generation_credits', {
  ownerId: text('owner_id').notNull().references(() => users.id),
  classId: text('class_id').notNull().references(() => classes.id),
  remaining: integer('remaining').notNull(),
  lastClaim: text('last_claim'),
  updatedBy: text('updated_by').references(() => users.id),
  updatedAt: integer('updated_at')
}, table => [primaryKey({columns:[table.ownerId,table.classId]})]);

export const labGenerationJobs = sqliteTable('lab_generation_jobs', {
  imageId: text('image_id').notNull().primaryKey().references(() => labImageReviews.id),
  ownerId: text('owner_id').notNull().references(() => users.id),
  classId: text('class_id').notNull().references(() => classes.id),
  claim: text('claim').notNull(),
  state: text('state').notNull(),
  created: integer('created').notNull(),
  taskId: text('task_id'),
  releasedAt: integer('released_at'),
  releasedBy: text('released_by').references(() => users.id)
});

export const studioPolicyHistory = sqliteTable('studio_policy_history', {
  scope: text('scope').notNull(),
  classId: text('class_id').references(() => classes.id),
  revision: integer('revision').notNull(),
  actorId: text('actor_id').notNull(),
  created: integer('created').notNull(),
  settings: text('settings').notNull()
}, table => [primaryKey({columns: [table.scope, table.revision]})]);
