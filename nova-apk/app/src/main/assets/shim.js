// Gives the page Android speech, voice and the Gemini API.
(()=>{
let rec=null,next=0;const waiting={};
window.SpeechRecognition=class{
  start(){rec=this;Native.listen()}
  abort(){Native.stopListen();if(rec===this){rec=null;setTimeout(()=>this.onend?.(),0)}}
};
window._heard=(text,error)=>{
  const r=rec;if(!r)return;rec=null;
  if(error)r.onerror?.({error});else if(text)r.onresult?.({results:[[{transcript:text}]]});
  r.onend?.();
};
window.SpeechSynthesisUtterance=class{constructor(t){this.text=t}};
Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
  getVoices:()=>[],
  cancel(){Native.stopSpeaking();for(const k in waiting)delete waiting[k]},
  speak(u){const id=String(++next);waiting[id]=u;Native.speak(id,u.text)}
}});
window._spoken=id=>{const u=waiting[id];delete waiting[id];u?.onend?.()};

const base64=blob=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result.split(',')[1]);f.readAsDataURL(blob)});
// Counts this app's own use. Google's daily quota resets on Pacific time.
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'America/Los_Angeles'});
window.geminiUsage=()=>{
  let u={};try{u=JSON.parse(localStorage.getItem('nova-usage'))||{}}catch(e){}
  return u.day===today()?u:{day:today(),requests:0,tokens:0,limited:false};
};
const count=change=>{const u=window.geminiUsage();change(u);localStorage.setItem('nova-usage',JSON.stringify(u))};
async function sample(msgs,opts={}){
  const contents=msgs.map(m=>({role:m.role==='assistant'?'model':'user',parts:[{text:m.content}]}));
  for(const img of opts.images||[])contents[contents.length-1].parts.push({inline_data:{mime_type:img.type,data:await base64(img)}});
  const call=search=>(count(u=>u.requests++),fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent',{
    method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':Native.key()},
    body:JSON.stringify(search?{contents,tools:[{google_search:{}}]}:{contents})}));
  let res=await call(opts.webSearch);
  if(!res.ok&&opts.webSearch)res=await call(false);
  if(res.status===429){count(u=>u.limited=true)}
  if(res.status===429)throw{code:'rate_limited',reason:'usage_limit'};
  if([400,401,403].includes(res.status)){Native.changeKey();throw{code:'bad_key'}}
  if(!res.ok)throw{code:'upstream_error'};
  const data=await res.json();
  count(u=>{u.tokens+=data.usageMetadata?.totalTokenCount||0;u.limited=false});
  const text=(data.candidates?.[0]?.content?.parts||[]).map(p=>p.text||'').join('').trim();
  if(!text)throw{code:'empty_completion'};
  return{text};
}
sample.limits=async()=>({images:true,webSearch:true});
window.claude={use:async name=>name==='sample'?sample:null};
})();
