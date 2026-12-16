export default function RadarMark(){
 return <span className="brand-mark radar-brand" aria-hidden="true">
  <svg viewBox="0 0 40 40" fill="none">
   <circle cx="20" cy="20" r="9"/>
   <path d="M20 4v7m0 18v7"/>
   <path className="radar-trace" d="M4 21h8l3-7 4 14 4-17 4 10h9"/>
  </svg>
 </span>;
}

export function QuakeBrand(){
 return <div className="quake-toolbar-brand">
  <div className="brand"><RadarMark/><span>QUAKE QUEST</span></div>
  <a className="quake-home-link" href="/"><span aria-hidden="true">←</span> Studio home</a>
 </div>;
}
