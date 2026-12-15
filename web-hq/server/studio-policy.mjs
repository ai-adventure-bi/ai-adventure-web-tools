import {studioTools} from '../src/studio-tools.mjs';

const empty = {revision: 0, rules: {}, session: null};
const statement = (db, sql, ...values) => db.prepare(sql).bind(...values);
const scopeFor = classId => classId === null ? 'global' : 'class:' + classId;

export async function readPolicy(db, classId) {
  const row = await statement(db, 'SELECT revision, settings FROM studio_policy_history WHERE scope=? ORDER BY revision DESC LIMIT 1', scopeFor(classId)).first();
  if(!row)return empty;
  const saved=JSON.parse(row.settings),rules={};
  const closed=saved.session&&(!saved.session.open||(saved.session.expiresAt!==null&&saved.session.expiresAt<=Date.now()));
  for(const [tool,{capabilities}] of Object.entries(studioTools)){
    const rule=saved.rules?.[tool];const blocked=rule?.enabled===false||rule?.hidden===true||!!rule?.blocked?.length||(closed&&capabilities.some(c=>sessionCapabilities.has(c)));
    rules[tool]={enabled:!blocked,hidden:false,blocked:[]};
  }
  return {revision:row.revision,rules,session:null};
}

export async function writePolicy(db, classId, actor, input, fail) {
  if (!Number.isSafeInteger(input.revision) || input.revision < 0 || input.revision >= 2147483647 ||
      !input.rules || typeof input.rules !== 'object' || Array.isArray(input.rules)) fail(400, 'Choose valid classroom settings.');
  for (const [tool, rule] of Object.entries(input.rules)) {
    if (!Object.hasOwn(studioTools, tool) || !rule || typeof rule !== 'object' ||
        Object.keys(rule).some(key => !['enabled', 'hidden', 'blocked'].includes(key)) ||
        typeof rule.enabled !== 'boolean' || typeof rule.hidden !== 'boolean' ||
        !Array.isArray(rule.blocked) || rule.blocked.length > studioTools[tool].capabilities.length ||
        rule.blocked.some(capability => !studioTools[tool].capabilities.includes(capability))) fail(400, 'Choose a valid tool and capabilities.');
  }
  const session = input.session ?? null;
  if (session !== null && (classId === null || typeof session.open !== 'boolean' ||
      (session.expiresAt !== null && (!session.open || !Number.isSafeInteger(session.expiresAt) || session.expiresAt <= Date.now())))) {
    fail(400, 'Set an open session with a future expiry, or close the session.');
  }
  const settings = {rules:Object.fromEntries(Object.entries(studioTools).map(([tool,{capabilities}])=>{const rule=input.rules[tool];return [tool,{enabled:rule?.enabled!==false&&!rule?.hidden&&!rule?.blocked?.length&&!(session&&!session.open&&capabilities.some(c=>sessionCapabilities.has(c))),hidden:false,blocked:[]}];})),session:null};
  const scope = scopeFor(classId);
  const result = await statement(db, `INSERT INTO studio_policy_history(scope, class_id, revision, actor_id, created, settings)
    SELECT ?, ?, ?, ?, ?, ? WHERE COALESCE((SELECT MAX(revision) FROM studio_policy_history WHERE scope=?),0)=?
    ON CONFLICT(scope, revision) DO NOTHING`,
    scope, classId, input.revision + 1, actor.id, Date.now(), JSON.stringify(settings), scope, input.revision).run();
  if (!result.meta.changes) fail(409, 'Another teacher changed these settings. Reload before saving.');
  return {revision: input.revision + 1, ...settings};
}

const sessionCapabilities = new Set(['ai', 'tripo', 'publish', 'camera', 'microphone']);

export async function requireStudentCapability(db, user, tool, capability, fail) {
  if (user.role !== 'student') return;
  if (!user.class_id || !Object.hasOwn(studioTools, tool)) fail(403, 'This tool requires a classroom.');
  const [global, classroom] = await Promise.all([readPolicy(db, null), readPolicy(db, user.class_id)]);
  for (const policy of [global, classroom]) {
    const rule = policy.rules[tool];
    if (rule?.enabled === false) fail(403, 'This action is disabled for your classroom.');
  }
  const session = classroom.session;
  if (session && sessionCapabilities.has(capability) &&
      (!session.open || (session.expiresAt !== null && session.expiresAt <= Date.now()))) fail(403, 'Ask your teacher to open the classroom session.');
}
