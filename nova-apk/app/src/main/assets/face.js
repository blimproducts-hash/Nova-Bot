// Face memory. Runs when camera and mic are both on. Saves only after a spoken "haan".
(()=>{
const URL_='https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15';
let people=[];try{people=JSON.parse(localStorage.getItem('nova-faces'))||[]}catch(e){}
const save=()=>localStorage.setItem('nova-faces',JSON.stringify(people));
const skipped=[],greeted=new Set();let ready=false,unknown=0;
window.forgetFaces=()=>{people=[];save();greeted.clear();skipped.length=0};

const talk=text=>new Promise(done=>{
  line('Nova',text);
  const u=new SpeechSynthesisUtterance(text);u.lang='hi-IN';u.onend=u.onerror=done;
  speechSynthesis.speak(u);setTimeout(done,3000+text.length*110);
});
const hear=()=>new Promise(done=>{
  const r=new SpeechRecognition();let got='';
  r.onresult=e=>got=e.results[0][0].transcript;
  r.onend=()=>done(got.trim());
  status('Sun rahi hoon...');setTimeout(()=>r.start(),300);
  setTimeout(()=>done(got.trim()),12000);
});

async function meet(face){
  await talk('Assalamu alaikum! Aapka naam kya hai?');
  const name=(await hear()).replace(/^(mera naam|मेरा नाम|main|मैं)\s+/i,'').replace(/\s+(hai|hoon|है|हूँ|हूं)\.?$/i,'').trim();
  if(!name){skipped.push(face);return}
  await talk(name+', kya main aapka chehra aur naam yaad rakhun? Haan ya nahi boliye.');
  const a=await hear();
  if(/^\s*(haan|han|ha|yes|हाँ|हां|हा)(\s|$|,|\.)/i.test(a)&&!/nahi|नहीं|mat|मत/i.test(a)){
    people.push({name,face:Array.from(face)});save();greeted.add(name);
    await talk('Theek hai '+name+', maine yaad kar liya.');
  }else{skipped.push(face);await talk('Theek hai, maine kuch save nahi kiya.')}
}

async function look(){
  const v=document.getElementById('video');
  if(!ready||!stream||!micOn||busy||speaking||!v.videoWidth)return;
  const found=await faceapi.detectAllFaces(v,new faceapi.TinyFaceDetectorOptions()).withFaceLandmarks().withFaceDescriptors();
  if(found.length!==1||busy||speaking){unknown=0;return}
  const face=found[0].descriptor,dist=b=>faceapi.euclideanDistance(face,b);
  let best=null,d=0.5;
  for(const p of people){const x=dist(p.face);if(x<d){d=x;best=p}}
  if(best){unknown=0;if(greeted.has(best.name))return}
  else{if(skipped.some(s=>dist(s)<0.5))return;if(++unknown<3)return}
  busy=true;rec?.abort();unknown=0;
  try{
    if(best){greeted.add(best.name);await talk('Assalamu alaikum '+best.name+'!')}
    else await meet(face);
  }finally{busy=false;status(micOn?'Sun rahi hoon...':'Mic dabao aur bolo');setTimeout(listen,300)}
}
const tick=()=>look().catch(()=>{}).finally(()=>setTimeout(tick,1200));

(async()=>{
  const s=document.createElement('script');s.src=URL_+'/dist/face-api.js';
  s.onload=async()=>{
    try{
      for(const n of ['tinyFaceDetector','faceLandmark68Net','faceRecognitionNet'])await faceapi.nets[n].loadFromUri(URL_+'/model/');
      ready=true;tick();
    }catch(e){line('Nova','Face pehchan load nahi hui.')}
  };
  s.onerror=()=>line('Nova','Face pehchan ke liye internet chahiye.');
  document.body.appendChild(s);
})();
})();
