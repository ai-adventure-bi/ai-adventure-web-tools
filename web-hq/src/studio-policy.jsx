import React, {useEffect, useState} from 'react';
import {studioTools} from './studio-tools.mjs';

export function StudioPolicy({classroom, api, post}) {
  const path = classroom ? '/studio/policy/' + encodeURIComponent(classroom.id) : '/studio/policy';
  const [policy, setPolicy] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [expiry, setExpiry] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    api(path).then(result => {
      if (!active) return;
      setPolicy(result);
      const date = result.session?.expiresAt && new Date(result.session.expiresAt);
      if (date) setExpiry(new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16));
    }).catch(error => { if (active) setNotice(error.message); });
    return () => { active = false; };
  }, [path, reload]);

  const update = (tool, rule) => setPolicy({...policy, rules: {...policy.rules, [tool]: rule}});
  const save = async event => {
    event.preventDefault();
    setBusy(true);
    setNotice('');
    try {
      const session = policy.session?.open ? {open: true, expiresAt: expiry ? new Date(expiry).getTime() : null} : policy.session;
      setPolicy(await post(path, {...policy, session}));
      setNotice('Settings saved.');
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy(false);
    }
  };

  return <form className="add-student" onSubmit={save}>
    <h3>{classroom ? classroom.name + ' tool access' : 'Global tool access'}</h3>
    {notice && <p role="status">{notice}</p>}
    {policy && <fieldset disabled={busy}>
      <legend>Tools and capabilities</legend>
      {Object.entries(studioTools).map(([tool, {label, capabilities}]) => {
        const rule = policy.rules[tool] ?? {enabled: true, hidden: false, blocked: []};
        return <fieldset key={tool} className="teacher-choices">
          <legend>{label}{tool === 'lab3d' ? ' (account saves, image review and generation)' : tool === 'topbot' ? ' (applies in account mode)' : tool !== 'webhq' && ' (applies after integration)'}</legend>
          <label><input type="checkbox" checked={rule.enabled} onChange={e => update(tool, {...rule, enabled: e.target.checked})}/> Available</label>
          {capabilities.map(capability => <label key={capability}>
            <input type="checkbox" checked={!rule.blocked.includes(capability)} onChange={e => update(tool, {...rule, blocked: e.target.checked ? rule.blocked.filter(value => value !== capability) : [...rule.blocked, capability]})}/>
            {' '}{({ai: 'AI', tripo: 'Tripo'})[capability] ?? capability.charAt(0).toUpperCase() + capability.slice(1)}
          </label>)}
        </fieldset>;
      })}
      {classroom && <>
        <label>Classroom session <select value={policy.session ? (policy.session.open ? 'open' : 'closed') : 'unrestricted'}
          onChange={e => setPolicy({...policy, session: e.target.value === 'unrestricted' ? null : {open: e.target.value === 'open', expiresAt: null}})}>
          <option value="unrestricted">No session limit</option><option value="open">Open</option><option value="closed">Closed</option>
        </select></label>
        {policy.session?.open && <label>Optional expiry (local time) <input type="datetime-local" value={expiry} onChange={e => setExpiry(e.target.value)}/></label>}
      </>}
      <button className="button primary">Save tool access</button>
    </fieldset>}
    <button className="button" type="button" disabled={busy} onClick={() => {setPolicy(null); setNotice(''); setExpiry(''); setReload(reload+1);}}>Reload settings</button>
  </form>;
}
