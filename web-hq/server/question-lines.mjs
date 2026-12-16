export function numberedCode(code){return String(code).split('\n').map((line,i)=>(i+1)+' | '+line).join('\n');}
function exactLocation(code,snippet){
 if(typeof snippet!=='string'||!snippet.trim()||snippet.length>500)return null;
 const normalized=code.replace(/\r\n/g,'\n'),needle=snippet.replace(/\r\n/g,'\n').trim();
 const pos=normalized.indexOf(needle);if(pos<0||normalized.indexOf(needle,pos+1)>=0)return null;
 const first=normalized.slice(0,pos).split('\n').length,last=first+needle.split('\n').length-1;
 return {first,last,needle};
}
export function groundedAnswer(reply,source,css,kind){
 let data;try{data=JSON.parse(reply.trim().replace(/^\s*```(?:json)?\s*/i,'').replace(/\s*```\s*$/,''));}catch{}
 const answer=typeof data?.answer==='string'&&data.answer.trim()?data.answer.trim():reply.trim();
 const refs=[],seen=new Set(),add=(file,snippet)=>{
  if(!['source','css'].includes(file))return;
  const loc=exactLocation(file==='css'?css:source,snippet);if(!loc)return;
  const name=file==='css'?'styles.css':kind==='html'?'index.html':'App.jsx',key=name+':'+loc.first+':'+loc.last;if(seen.has(key))return;
  seen.add(key);const quote=loc.needle.replace(/\s+/g,' ').replace(/`/g,"'").slice(0,140);
  refs.push('- **'+name+' · '+(loc.last===loc.first?'line '+loc.first:'lines '+loc.first+'–'+loc.last)+'** — '+quote);
 };
 if(Array.isArray(data?.locations))for(const loc of data.locations.slice(0,8))add(loc?.file,loc?.code);
 // Plain-text fallback: exact snippets already quoted in Markdown.
 if(!refs.length)for(const m of answer.matchAll(/(?<!`)`([^`\n]{3,150})`(?!`)/g)){const a=exactLocation(source,m[1]),b=exactLocation(css,m[1]);if(a&&!b)add('source',m[1]);if(b&&!a)add('css',m[1]);if(refs.length>=6)break;}
 return answer+(refs.length?'\n\n**Where to find it (verified against the code you asked about)**\n'+refs.join('\n'):'\n\nNo exact code location could be verified for this answer. Ask about a specific variable or select the relevant code.');
}
