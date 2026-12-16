import React, {useEffect, useState} from 'react';
import {studioTools} from './studio-tools.mjs';

export function StudioPolicy({classroom, api, post}) {
  const path = '/studio/policy/' + encodeURIComponent(classroom.id);
  const [policy, setPolicy] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    api(path).then(result => {
      if (!active) return;
      setPolicy(result);
    }).catch(error => { if (active) setNotice(error.message); });
    return () => { active = false; };
  }, [path, reload]);

  const update = (tool, rule) => setPolicy({...policy, rules: {...policy.rules, [tool]: rule}});
  const save = async event => {
    event.preventDefault();
    setBusy(true);
    setNotice('');
    try {
      const rules=Object.fromEntries(Object.keys(studioTools).map(tool=>[tool,{enabled:policy.rules[tool]?.enabled!==false,hidden:false,blocked:[]}]));
      setPolicy(await post(path,{revision:policy.revision,rules,session:null}));
      setNotice('Settings saved.');
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy(false);
    }
  };

  return <form className="add-student" onSubmit={save}>
    <h3>{classroom.name + ' tool access'}</h3>
    {notice && <p role="status">{notice}</p>}
    {policy && <fieldset disabled={busy}>
      <legend>Enabled tools</legend>
      <p>Choose the tools students can open in this classroom.</p>
      <div className="teacher-choices tool-toggles">{Object.entries(studioTools).map(([tool,{label}])=>{
        const rule=policy.rules[tool]??{enabled:true};
        return <label key={tool}><input type="checkbox" checked={rule.enabled} onChange={e=>update(tool,{enabled:e.target.checked,hidden:false,blocked:[]})}/> {label}</label>;
      })}</div>
      <button className="button primary">Save tool access</button>
    </fieldset>}
    <button className="button" type="button" disabled={busy} onClick={() => {setPolicy(null); setNotice(''); setReload(reload+1);}}>Reload settings</button>
  </form>;
}
