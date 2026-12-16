'use client';
import RewardCelebration,{type Reward} from './reward-celebration';
import SessionRank from './session-rank';
import {useHeyOtto,OttoConnection,ottoApi,type Prediction} from './heyotto';
import OttoComparison from './otto-comparison';
import {QuakeBrand} from './radar-mark';
import {lazy,Suspense,useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {StationPhoto,EnvironmentCard,useStationEnvironments,type BgsStation} from './station-context';
import InvestigationWaveform,{type View,type Tool} from './investigation-waveform';
import {clamp,distanceKm,ringKm,relativeTime,pointsFor,overlap,type Picks,type Point} from './investigation-math';
import './investigation.css';
import EarthquakeStory from './earthquake-story';
const QuakeMap=lazy(()=>import('./quake-map'));
type Case={id:string;date:string;magnitude:number|null;verified:boolean};
type Station=BgsStation&{location:string;channel:string;rate:number;quality:number;method:string};
type Manifest=Case&{duration:number;depth:number;stations:Station[];requested:number;rejected:{code:string;reason:string}[]};
type Progress={account:string|null;score:number;solved:number;earned?:number};
type Attempt={account:string;caseId:string;guess:Point;count:number};
const progressUrl='/web-hq/api/studio/quake/progress';
type Answer={place:string;time:string;lat:number;lon:number;depth:number;magnitude:number;link:string;arrivals:{code:string;p:number;uncertainty:number;method:string}[]};
const colours=['#ff8067','#49d7bd','#f5c85d','#bc9cf4','#65b9ee','#f38fc0'];
async function api<T>(url:string,options?:RequestInit):Promise<T>{const r=await fetch(url,options);let data;try{data=await r.json()}catch{throw Error('The waveform service is not running. Launch Quake Quest with Start Quake Quest.cmd.')}if(!r.ok)throw Error((data as {error?:string}).error||'Service unavailable');return data as T;}
function dateOnly(value:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return value;const d=new Date(value+'T12:00:00Z');return Number.isNaN(d.getTime())?value:new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(d)}
export default function DetectiveGame({onMode}:{onMode:(mode:'maker'|'explorer')=>void}){
 const [cases,setCases]=useState<Case[]>([]);const [caseId,setCaseId]=useState('');const [count,setCount]=useState(3);const [manifest,setManifest]=useState<Manifest|null>(null);const [loading,setLoading]=useState(true);const [error,setError]=useState('');const [retry,setRetry]=useState(0);const [view,setView]=useState<View>({start:0,span:7200});const [tool,setTool]=useState<Tool>('highlight');const [gain,setGain]=useState(1);const [picks,setPicks]=useState<Record<string,Picks>>({});const [guess,setGuess]=useState<Point|null>(null);const [answer,setAnswer]=useState<Answer|null>(null);const [selected,setSelected]=useState<string>();const [score,setScore]=useState(0);const [awarded,setAwarded]=useState<Set<string>>(new Set());const [earned,setEarned]=useState(0);const [help,setHelp]=useState(false);const [chooser,setChooser]=useState(false);const [revealing,setRevealing]=useState(false);const [notice,setNotice]=useState('');const [pinLat,setPinLat]=useState('54.5');const [pinLon,setPinLon]=useState('-3');
 const [roundKey,setRoundKey]=useState(()=>crypto.randomUUID());const [submitted,setSubmitted]=useState(false);const [aiResult,setAiResult]=useState<Prediction|null>(null);const [aiMessage,setAiMessage]=useState('');const [aiAttempted,setAiAttempted]=useState(false);const [waitingAi,setWaitingAi]=useState(false);const skipAi=useRef(false);const activeRound=useRef(roundKey);activeRound.current=roundKey;
 const [story,setStory]=useState(false);const [reward,setReward]=useState<Reward|null>(null);const dismissReward=useCallback(()=>setReward(null),[]);
 const revealGuard=useRef(false);const result=useRef<HTMLDivElement>(null);const activeCase=useRef(caseId);activeCase.current=caseId;
 const [progress,setProgress]=useState<Progress|null>(null);
 const [progressError,setProgressError]=useState('');
 const [savingProgress,setSavingProgress]=useState(false);
 const [unsaved,setUnsaved]=useState<Attempt[]>([]);
 const [progressRetry,setProgressRetry]=useState(0);
 useEffect(()=>{
  let active=true;setProgressError('');
  fetch(progressUrl,{cache:'no-store',signal:AbortSignal.timeout(10000)}).then(async response=>{
   if(response.status===404||response.headers.get('content-type')?.includes('text/html'))return {account:null,score:0,solved:0};
   if(!response.ok)throw Error('Saved progress could not load.');
   return await response.json() as Progress;
  }).then(data=>{if(active){setProgress(data);if(data.account)setScore(data.score);}})
   .catch(()=>{if(active){setProgress({account:null,score:0,solved:0});setProgressError('Saved progress is unavailable. Reload it to play with your account.');}});
  return()=>{active=false;};
 },[progressRetry]);
 async function saveAttempt(attempt:Attempt){
  const saved=await api<Progress>(progressUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(attempt),signal:AbortSignal.timeout(40000)});
  setProgress(saved);setScore(saved.score);
  setUnsaved(previous=>previous.filter(item=>item.caseId!==attempt.caseId));
  return saved;
 }
 async function retryProgress(){
  if(savingProgress||revealing)return;
  if(!unsaved.length){setProgress(null);setProgressRetry(n=>n+1);return;}
  setSavingProgress(true);setProgressError('');
  try{for(const attempt of unsaved)await saveAttempt(attempt);}
  catch(e){setProgressError((e as Error).message);}
  finally{setSavingProgress(false);}
 }
 useEffect(()=>{if(caseId)return;let active=true;setLoading(true);setError('');api<Case[]>('/api/quake-quest/investigation/cases').then(d=>{if(active){const live=d.filter(c=>!c.verified);setCases(live);if(!live.length)throw Error('No recent earthquakes are available. Please retry shortly.');setCaseId(live[0].id)}}).catch(e=>{if(active){setError(e.message);setLoading(false)}});return()=>{active=false}},[caseId,retry]);
 useEffect(()=>{if(!caseId)return;let active=true;setLoading(true);setError('');api<Manifest>(`/api/quake-quest/investigation/manifest?case=${encodeURIComponent(caseId)}&count=${count}`).then(d=>{if(active){setManifest(d);setSelected(s=>d.stations.some(st=>st.code===s)?s:d.stations[0]?.code)}}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[caseId,count,retry]);
 const stations=manifest?.id===caseId?manifest.stations:[];const {environments,loading:envLoading}=useStationEnvironments(stations,1200);
 const otto=useHeyOtto(caseId,roundKey,stations,submitted);
 const mapStations=useMemo(()=>stations.map((s,i)=>({...s,color:colours[i],distance:0,delay:0})),[stations]);
 const rings=stations.flatMap((s,i)=>{const distance=ringKm(picks[s.code]||{});return distance==null?[]:[{lat:s.lat,lon:s.lon,distance,color:colours[i],code:s.code}]});
 const errorKm=answer&&guess?distanceKm(guess,answer):0;
 function move(v:View){const span=clamp(v.span,3,7200);setView({start:clamp(v.start,0,7200-span),span})}
 function zoom(span:number){move({start:view.start+view.span/2-span/2,span})}
 function choose(id:string){setRetry(n=>n+1);setRoundKey(crypto.randomUUID());setSubmitted(false);setAiResult(null);setAiMessage('');setAiAttempted(false);setWaitingAi(false);skipAi.current=false;setReward(null);setStory(false);setCaseId(id);setManifest(null);setPicks({});setGuess(null);setAnswer(null);setView({start:0,span:7200});setNotice('');setTool('highlight');setGain(1);setChooser(false);setEarned(0);revealGuard.current=false;setRevealing(false)}
 async function hint(){const id=caseId;try{const d=await api<View>(`/api/quake-quest/investigation/hint?case=${encodeURIComponent(id)}`);if(activeCase.current===id){move(d);setNotice('Search these two minutes. This is a broad clue, not a P or S pick.')}}catch(e){setNotice((e as Error).message)}}
 async function reveal(){
  if(!guess||answer||revealGuard.current||loading||!progress||savingProgress)return;
  revealGuard.current=true;setSubmitted(true);setRevealing(true);const id=caseId,key=roundKey;
  try{
   const participates=await otto.commit(guess,picks,count);if(activeRound.current!==key)return;
   let d:Answer;let scoredGuess=guess;
   if(participates){
    setAiAttempted(true);setWaitingAi(true);
    for(;;){
     if(activeRound.current!==key)return;
     const reply=await ottoApi<(Answer&{waiting?:false;ai:Prediction|null;ai_message:string;submission:{guess:Point;picks:Record<string,Picks>;count:number}})|{waiting:true}>('reveal',{round:key,skip:skipAi.current});
     if(activeRound.current!==key)return;
     if(reply.waiting){await new Promise(r=>setTimeout(r,1500));continue}
     d=reply;scoredGuess=reply.submission.guess;setGuess(scoredGuess);setPicks(reply.submission.picks);setAiResult(reply.ai);setAiMessage(reply.ai_message);break;
    }
   }else{d=await api<Answer>('/api/quake-quest/investigation/reveal',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({case:id,count})});if(otto.round){setAiAttempted(true);setAiMessage(otto.round.message)}}
   if(activeRound.current!==key)return;
   setAnswer(d);
   if(progress.account){
    const attempt=unsaved.find(item=>item.caseId===id)||{account:progress.account,caseId:id,guess:scoredGuess,count};
    setSavingProgress(true);setProgressError('');
    try{
     const saved=await saveAttempt(attempt);
     const points=saved.earned??0;
     if(activeRound.current===key){setEarned(points);if(points>0)setReward({points,before:saved.score-points,after:saved.score,caseId:id,saved:true});}
    }catch(e){
     setUnsaved(previous=>previous.some(item=>item.caseId===id)?previous:[...previous,attempt]);
     setProgressError('Points could not save. '+(e as Error).message);
    }finally{setSavingProgress(false);}
   }else{
    const points=awarded.has(id)?0:pointsFor(distanceKm(scoredGuess,d));
    setEarned(points);if(points>0)setReward({points,before:score,after:score+points,caseId:id});
    setScore(s=>s+points);setAwarded(s=>new Set([...s,id]));
   }
   setTimeout(()=>result.current?.focus(),0);
  }catch(e){if(activeRound.current===key){setNotice((e as Error).message);revealGuard.current=false}}
  finally{if(activeRound.current===key){setRevealing(false);setWaitingAi(false)}}
 }
 const canReveal=!!guess&&stations.length>=3&&!loading&&!error&&!!progress&&!savingProgress;
 return <main className="app-shell investigation-shell">
 <header className="topbar"><QuakeBrand/><div className="invest-header-navigation"><div className="invest-case-selector"><button className="mission-pill" onClick={()=>setChooser(v=>!v)} aria-expanded={chooser}><span className="live-dot"/>LIVE BGS CASE <b>CHOOSE CASE ⌄</b></button>{chooser&&<div className="mission-chooser"><div><b>CHOOSE AN EARTHQUAKE</b><small>Recent BGS earthquakes. Times and locations stay hidden.</small></div>{cases.map(c=><button key={c.id} onClick={()=>choose(c.id)} className={caseId===c.id?'current':''}><span>{c.magnitude==null?'BGS':`M ${c.magnitude.toFixed(1)}`}</span><b>{dateOnly(c.date)}</b><small>Live · availability checked</small></button>)}</div>}</div><div className="mode-switch"><button className="active" aria-current="page">🔎 SOLVE A QUAKE</button><button onClick={()=>onMode('maker')}>⚡ MAKE A QUAKE</button><button onClick={()=>onMode('explorer')}>📡 EXPLORE STATIONS</button></div></div><button className="invest-help" aria-label="How to investigate" onClick={()=>setHelp(v=>!v)}>?</button><div className="score-and-rank"><SessionRank score={score} saved={!!progress?.account}/><div className="session-score"><b>★ {score.toLocaleString()}</b><small>{progress?.account?progress.solved:awarded.size} solved · {progress?.account?'saved to Studio':'this session'}</small></div></div></header>

 {(progressError||unsaved.length>0)&&<div className="invest-progress-notice" role="status"><p>{progressError||'Some points have yet to be saved.'}</p><button type="button" disabled={savingProgress||revealing} onClick={()=>void retryProgress()}>{unsaved.length?'Retry saving points':'Reload saved progress'}</button></div>}
 {help&&<div className="invest-help-card"><button aria-label="Close help" onClick={()=>setHelp(false)}>×</button><h2>Become a signal detective</h2><ol><li>Highlight a matching disturbance at three stations.</li><li>Zoom in. Mark P at the first change, then try S at the later wave.</li><li>Your P–S time difference draws a distance ring. Compare the rings and place a pin on the map.</li><li>Add up to six stations for more evidence, then reveal.</li></ol><p>Pinch to zoom; choose Pan to drag. All rows share one timeline. S can be hard to see: keep uncertain picks tentative. Each case earns points once. Signed-in players keep their progress across sessions.</p></div>}
 <section className="game-layout"><aside className="clue-panel investigation-panel"><div className="invest-intro"><div className="eyebrow">SEISMIC INTELLIGENCE / FIELD DESK</div><h1>ASSIGNED MISSION:<br/><em>Locate the epicentre.</em></h1><p>Find the matching vibrations in each recording. Highlight the clue and zoom in, then place the P- and S-wave markers onto the waveform. The difference between them calculates the distance rings on the map. Use the rings to find the earthquake’s epicentre.</p><div className="invest-facts"><span>{dateOnly(manifest?.date||cases.find(c=>c.id===caseId)?.date||'BGS case')}</span><span>{manifest?.magnitude!=null?`M ${manifest.magnitude.toFixed(1)}`:'Earthquake'}</span><span>2-hour recording</span></div></div>
 <div className="invest-controls"><div className="station-count"><label>Investigate with <select aria-label="Number of stations" value={count} disabled={submitted||!!answer||revealing} onChange={e=>setCount(Number(e.target.value))}>{[3,4,5,6].map(n=><option key={n} value={n}>{n} stations</option>)}</select></label><button disabled={!caseId||loading} onClick={hint}>Search hint</button></div><small>Extra stations add evidence, not guaranteed accuracy.</small>
 <div className="invest-tools" role="group" aria-label="Waveform tools">{(['highlight','pan','p','s'] as Tool[]).map(t=><button key={t} className={`phase-tool-${t}`} aria-pressed={tool===t} onClick={()=>setTool(t)}>{t==='highlight'?'▧ Highlight':t==='pan'?'↔ Pan':`${t.toUpperCase()}-wave`}</button>)}</div>
 <div className="invest-timeline"><label className="shared-zoom">Zoom <input type="range" aria-label="Shared waveform zoom" aria-valuetext={`${view.span.toFixed(1)} seconds visible`} min="0" max="1000" step="any" value={1000*Math.log(7200/view.span)/Math.log(2400)} onChange={e=>zoom(7200/Math.pow(2400,Number(e.target.value)/1000))}/><span>2 hours ↔ 3 seconds</span></label><label className="wave-gain">Gain <select aria-label="Waveform gain" value={gain} onChange={e=>setGain(Number(e.target.value))}>{[1,3,10].map(n=><option key={n} value={n}>{n}×</option>)}</select></label></div><div className="invest-axis"><b>{relativeTime(view.start)} – {relativeTime(view.start+view.span)}</b><span>minutes:seconds since recording began</span></div></div>
 {notice&&<p className="invest-notice" role="status">{notice}</p>}{loading&&<p className="invest-notice" role="status"><span className="contact-radar" aria-hidden="true"/>Contacting seismograph stations…</p>}{error&&<div className="invest-error" role="alert">{error}<button onClick={()=>setRetry(n=>n+1)}>Retry</button></div>}
 {!loading&&stations.length<count&&<p className="invest-notice">Only {stations.length} suitable recordings were found. {stations.length<3?'At least three are needed; try another case.':'You can investigate with these stations.'}</p>}
 <div className="invest-shared-instructions"><small role="status">{rings.length} of {stations.length} stations have a P–S distance</small></div>
 <div className="otto-status"><span role="status">{otto.round?.message||(otto.connected?'HeyOtto connected · waiting for three stations.':'Solo investigation')}</span><button onClick={()=>otto.setOpen(true)} disabled={revealing}>{otto.connected?'HeyOtto connection':'Connect HeyOtto'}</button></div>
 {answer&&aiResult&&<div className="otto-wave-legend">Solid P/S: you · Dashed violet P/S: HeyOtto</div>}
 <div className="invest-stations">{stations.map((s,i)=>{const p=picks[s.code]||{},envKey=`${s.network}.${s.code}`;return <article key={`${caseId}:${s.code}`} data-station={s.code} className={`invest-station ${selected===s.code?'selected':''}`} style={{'--station-color':colours[i]} as React.CSSProperties}>
 <div className="invest-station-heading"><StationPhoto station={s}/><button onClick={()=>setSelected(s.code)}><small>STATION {i+1} · {s.network}.{s.code}.{s.location}.{s.channel}</small><b>{s.code} · {s.name===s.code?'BGS inventory site':s.name.split(',')[0]}</b><span>{s.method==='manual'?'Manually reviewed P order':'Automatic candidate order · check the trace'}</span></button><div className="wave-card-actions"><button className="zoom-to-clue" disabled={p.a==null||p.b==null||p.a===p.b} onClick={()=>{const span=clamp(Math.abs(p.b!-p.a!)*1.15,3,7200);move({start:(p.a!+p.b!)/2-span/2,span})}}>Zoom to Clue</button><button className="reset-zoom" onClick={()=>move({start:0,span:7200})}>Reset Zoom</button></div></div>
 <InvestigationWaveform caseId={caseId} code={s.code} count={count} view={view} tool={tool} picks={p} color={colours[i]} gain={gain} locked={submitted||!!answer||revealing||loading} aiPicks={answer&&aiResult?aiResult.phases.stations.find(row=>aiResult.mapping.find(m=>m.station_id===row.station_id)?.code===s.code):undefined} onView={move} onPicks={next=>{if(submitted||revealGuard.current)return;setPicks(all=>({...all,[s.code]:next}));setSelected(s.code)}}/>

 <details className="invest-noise"><summary>Surrounding noise risk: <b>{environments[envKey]?.available?environments[envKey].noiseRisk.toUpperCase():envLoading[envKey]?'checking…':'unknown'}</b> · map estimate ⌄</summary><EnvironmentCard station={s} environment={environments[envKey]} loading={envLoading[envKey]}/></details>

 </article>})}</div>
 <details className="invest-science"><summary>How accurate are our rings?</summary><p>P travels at 6 km/s and S at 3.5 km/s in this simple model: distance = (S − P) ÷ (1/3.5 − 1/6). We draw this underground path length as a surface radius, ignoring depth and changing rock layers. Rings may not meet perfectly.</p><p>These are vertical recordings; S may be unclear. The biggest spike is not always S. Leave uncertain picks blank or test a tentative pick. HeyOtto, when connected, makes an independent interpretation; its picks are not reference answers.</p>{manifest?.rejected.length? <><b>Stations checked but omitted</b>{manifest.rejected.map(s=><p key={s.code}>{s.code}: {s.reason}</p>)}</>:null}</details>
 </aside><section className="map-stage investigation-map"><Suspense fallback={<div className="map-loading">Drawing station map…</div>}><QuakeMap stations={mapStations} nearestCodes={mapStations.map(s=>`${s.network}.${s.code}`)} showAll={false} selected={Math.max(0,stations.findIndex(s=>s.code===selected))} selectedCode={selected?`GB.${selected}`:undefined} onSelect={code=>{const short=code.split('.')[1];setSelected(short);document.querySelector(`[data-station="${short}"]`)?.scrollIntoView({behavior:'smooth',block:'nearest'})}} guess={guess} onGuess={p=>{if(!submitted&&!answer&&!revealing&&!revealGuard.current)setGuess(p)}} target={answer?{lat:answer.lat,lon:answer.lon}:{lat:0,lon:0}} revealed={!!answer} missionKey={caseId} clueRings={rings} investigation aiGuess={answer?aiResult?.location:undefined} comparison={!!answer&&aiAttempted}/></Suspense>
 <div className="map-caption"><span>⌁</span><div><b>{answer?'The earthquake revealed':rings.length?'Follow your distance rings':'Your wave analysis will draw distance rings.'}</b><small>{answer?answer.place:`${rings.length} of ${stations.length} stations have a P–S distance`}</small></div></div>
 <div className="invest-map-bottom">{answer?<div className="invest-result" ref={result} tabIndex={-1}><div className="result-heading"><span>CASE REVEALED</span><span className="case-points-earned result-points">{earned?`+${earned.toLocaleString()} points`:savingProgress?'Saving points…':unsaved.some(attempt=>attempt.caseId===caseId)?'Points waiting to save':'0 points earned'}</span></div>
 <h2>Your guess was {errorKm.toFixed(1)} km away</h2>
 <p className="result-place"><b>{answer.place}</b> · Magnitude {answer.magnitude} · {answer.depth} km deep</p>
 <details><summary>Earthquake details</summary>
 <p>{new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'medium',timeZone:'UTC'}).format(new Date(answer.time))} UTC</p>
 <p>Epicentre: {answer.lat.toFixed(3)}°, {answer.lon.toFixed(3)}°</p>
 <p>Your pin: {guess?.lat.toFixed(3)}°, {guess?.lon.toFixed(3)}°</p>
 <a href={answer.link} target="_blank" rel="noreferrer">Official BGS event ↗</a></details>
 {aiAttempted&&guess&&<details><summary>Compare with HeyOtto</summary><OttoComparison prediction={aiResult} message={aiMessage} guess={guess} actual={answer} onWindow={move}/></details>}
 <details><summary>What did your evidence show?</summary><p>P order: {answer.arrivals.map(a=>a.code).join(' → ')}. Reference onsets are approximate; live candidates can be wrong. S picks are not scored.</p><p>Scientists compare several stations to separate local noise from earthquakes. Reliable P–S delays constrain the source. Our teaching windows run from P−1s to P+25s; overlap is not an exact event-duration score.</p>{answer.arrivals.map(ref=>{const p=picks[ref.code]||{};return <div className="arrival-feedback" key={ref.code}><b>{ref.code} · Reference P: {relativeTime(ref.p)} ± {ref.uncertainty}s</b><span>{ref.method} estimate. {p.p==null?'No P pick placed.':`Your P: ${Math.abs(p.p-ref.p).toFixed(1)}s from this estimate.`}</span><span>{overlap(p,ref.p)==null?'No highlight placed.':`${overlap(p,ref.p)}% overlap with the broad teaching window.`}</span></div>})}</details><button className="discover-earthquake" onClick={()=>setStory(true)}>Discover this earthquake →</button><button onClick={()=>choose(cases[(cases.findIndex(c=>c.id===caseId)+1)%cases.length].id)}>Next case →</button></div>:<div className="invest-submit"><p>{guess?`Your pin: ${guess.lat.toFixed(3)}°, ${guess.lon.toFixed(3)}°`:'Tap the map where your rings meet.'}</p><button disabled={!canReveal||revealing} onClick={reveal}>{revealing?(waitingAi?'Answer locked · waiting for HeyOtto…':'Locking your answer…'):submitted?'Retry reveal · answer locked':'Lock answer & reveal earthquake →'}</button>{waitingAi&&<button onClick={()=>{skipAi.current=true}}>Proceed without HeyOtto’s result</button>}<details><summary>Place pin with coordinates</summary><label>Latitude <input aria-label="Guess latitude" type="number" value={pinLat} onChange={e=>setPinLat(e.target.value)}/></label><label>Longitude <input aria-label="Guess longitude" type="number" value={pinLon} onChange={e=>setPinLon(e.target.value)}/></label><button disabled={submitted||revealing} onClick={()=>{if(submitted||revealGuard.current)return;const lat=Number(pinLat),lon=Number(pinLon);if(pinLat&&pinLon&&Math.abs(lat)<=90&&Math.abs(lon)<=180)setGuess({lat,lon})}}>Place pin</button></details></div>}</div>
 </section></section><OttoConnection open={otto.open} connected={otto.connected} onClose={()=>otto.setOpen(false)} onConnected={otto.onConnected} onDisconnect={otto.disconnect}/>{reward&&<RewardCelebration key={reward.caseId} reward={reward} onDismiss={dismissReward}/>} {story&&answer&&<EarthquakeStory answer={answer} onClose={()=>setStory(false)} onNext={()=>choose(cases[(cases.findIndex(c=>c.id===caseId)+1)%cases.length].id)}/>}</main>;
}
