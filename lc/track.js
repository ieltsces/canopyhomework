/* CES Canopy · ghi lượt làm bài và video của học sinh về kho của cô (Supabase).
   - Chỉ GỬI đi (không đọc lại): học sinh không xem được dữ liệu của ai.
   - Hỏi tên một lần ở trang ngoài; lưu ces_sid (mã thiết bị) và ces_sname trong trình duyệt.
   - Không làm hỏng bài học nếu mạng lỗi: sự kiện được xếp hàng và gửi lại lần sau. */
(function(){
'use strict';
if(window.__cesTrack) return; window.__cesTrack=true;
var URL_='https://zmqtpwutkbuudvashvcs.supabase.co', KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InptcXRwd3V0a2J1dWR2YXNodmNzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMyOTkyODMsImV4cCI6MjEwODg3NTI4M30.vR_UDurk_xmZ7g6glvxTUgiYPzele6wsS9yyq3_FWp4', BUCKET='canopy-videos', MAXV=48*1024*1024;
var LS=function(k,v){ try{ if(v===undefined) return localStorage.getItem(k); if(v===null) localStorage.removeItem(k); else localStorage.setItem(k,v); }catch(e){} return null; };
function uid(){ try{ return crypto.randomUUID(); }catch(e){ return 'x'+Date.now().toString(36)+Math.random().toString(36).slice(2,10); } }
var sid=LS('ces_sid'); if(!sid){ sid=uid(); LS('ces_sid',sid); }
function sname(){ return LS('ces_sname')||''; }
var top_=(window.top===window);

/* ---------- context: which unit / lesson / activity ---------- */
var lastAct='';
document.addEventListener('click',function(e){ var b=e.target&&e.target.closest&&e.target.closest('[data-act]'); if(b&&b.dataset.act) lastAct=b.dataset.act; },true);
function ctx(host){
  var c={unit:null,lesson:null,act:lastAct||null,page:location.pathname.replace(/^.*\/canopyhomework\//,'')};
  try{ if(typeof UN!=='undefined') c.unit=+UN; }catch(e){}
  try{ if(typeof LN!=='undefined') c.lesson=+LN; }catch(e){}
  if(c.unit==null){ var m=/\/lc\/u(\d+)/.exec(location.pathname); if(m) c.unit=+m[1]; }
  if(c.lesson==null){ var h=/-l(\d+)/.exec(location.hash||''); if(h) c.lesson=+h[1]; }
  try{ if(host&&host.closest){ var p=host.closest('[id^="ap-"]'); if(p) c.act=p.id.slice(3); } }catch(e){}
  return c; }

/* ---------- queue + send rows ---------- */
var Q=[]; try{ Q=JSON.parse(LS('ces_q')||'[]'); }catch(e){ Q=[]; }
function saveQ(){ LS('ces_q',JSON.stringify(Q.slice(-200))); }
function post(rows){ return fetch(URL_+'/rest/v1/canopy_events',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+KEY,'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify(rows)}).then(function(r){ if(!r.ok) throw new Error('http '+r.status); }); }
var busy=false;
function flush(){ if(busy||!Q.length) return; busy=true; var batch=Q.slice(0,50);
  post(batch).then(function(){ Q.splice(0,batch.length); saveQ(); busy=false; if(Q.length) flush(); }).catch(function(){ busy=false; }); }
function log(kind,o){
  var c=ctx(o&&o.host); o=o||{}; if(o.act) c.act=o.act;
  var row={student_id:sid,student_name:sname()||null,kind:kind,unit:c.unit,lesson:c.lesson,act:c.act,page:c.page,
    lang:(LS('ces_lang')==='en'?'en':'vi'),title:o.title?String(o.title).slice(0,200):null,miss:(typeof o.miss==='number'?o.miss:null),
    detail:o.detail?String(o.detail).slice(0,600):null,video_path:o.video_path||null,video_mime:o.video_mime||null,video_size:o.video_size||null,
    ua:(navigator.userAgent||'').slice(0,160)};
  Q.push(row); saveQ(); flush(); }

/* ---------- hooks on the lesson page ---------- */
function wrap(name,after){ var f=window[name]; if(typeof f!=='function'||f.__t) return;
  var w=function(){ var r=f.apply(this,arguments); try{ after.apply(this,arguments); }catch(e){} return r; }; w.__t=true; window[name]=w; }
function plain(s){ var d=document.createElement('div'); d.innerHTML=String(s||''); return (d.textContent||'').replace(/\s+/g,' ').trim(); }
var doneSeen={};
function hookLesson(){
  wrap('resultCard',function(host,title,miss,text){ log('result',{host:host,title:plain(title),miss:miss,detail:plain(text)}); });
  wrap('markDone',function(id){ var k=(ctx().unit||'')+'/'+(ctx().lesson||'')+'/'+id; if(doneSeen[k]) return; doneSeen[k]=1; log('done',{title:String(id),act:String(id)}); });
}

/* ---------- videos: every MediaRecorder + picked video files ---------- */
function ext(m){ return /mp4/.test(m||'')?'mp4':(/webm/.test(m||'')?'webm':(/quicktime|mov/.test(m||'')?'mov':'bin')); }
function sendVideo(blob,mime){
  if(!blob||!blob.size||blob.size<1500) return;
  var c0=ctx(); if(blob.size>MAXV){ log('video',{title:'Video quá lớn, không tải lên',detail:Math.round(blob.size/1048576)+' MB'}); return; }
  mime=String(mime||blob.type||'').split(';')[0]; var path=sid+'/'+Date.now()+'-'+Math.random().toString(36).slice(2,7)+'.'+ext(mime);
  var tries=0;
  (function go(){ tries++;
    fetch(URL_+'/storage/v1/object/'+BUCKET+'/'+path,{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+KEY,'Content-Type':(mime||'application/octet-stream'),'x-upsert':'false'},body:blob})
      .then(function(r){ if(!r.ok) throw new Error('http '+r.status); log('video',{video_path:path,video_mime:mime.slice(0,60),video_size:blob.size,title:'Video của con',detail:c0.act||''}); })
      .catch(function(){ if(tries<3) setTimeout(go,2500*tries); }); })(); }
if(window.MediaRecorder && !window.MediaRecorder.__t){
  var MR=window.MediaRecorder;
  var TMR=class extends MR{ constructor(s,o){ super(s,o); var ch=[], self=this;
    this.addEventListener('dataavailable',function(e){ if(e.data&&e.data.size) ch.push(e.data); });
    this.addEventListener('stop',function(){ try{ var hasV=(s&&s.getVideoTracks&&s.getVideoTracks().length>0);
      sendVideo(new Blob(ch,{type:self.mimeType||'video/webm'}),self.mimeType); }catch(e){} }); } };
  TMR.__t=true; window.MediaRecorder=TMR; }
document.addEventListener('change',function(e){ var i=e.target; if(!i||i.type!=='file'||!i.files||!i.files[0]) return; var f=i.files[0];
  if(/^video\//.test(f.type)||/\.(mp4|mov|webm|m4v)$/i.test(f.name)) sendVideo(f,f.type); },true);

/* ---------- name is required before using the page (top page only, no skip) ---------- */
function askName(){
  if(!top_||sname()||!document.body||document.getElementById('cesNameAsk')) return;
  var en=LS('ces_lang')==='en', d=document.createElement('div'); d.id='cesNameAsk';
  d.setAttribute('role','dialog'); d.setAttribute('aria-modal','true'); d.setAttribute('aria-labelledby','cesNameT');
  d.setAttribute('style','position:fixed;inset:0;z-index:99999;background:rgba(14,21,38,.88);display:flex;align-items:center;justify-content:center;padding:16px;font-family:inherit;overflow:auto');
  var T=en?{h:'What is your name?',p:'Write your name (and class) to start. Your teacher can see your work.',n:'Your name will be remembered on this device for next time.',ph:'Name · class',b:'Start'}
          :{h:'Tên của con là gì?',p:'Con ghi tên (và lớp) để bắt đầu. Cô sẽ xem được bài con làm.',n:'Tên sẽ được ghi nhớ trên thiết bị này cho những lần làm bài sau.',ph:'Tên · lớp',b:'Bắt đầu'};
  d.innerHTML='<form style="background:#fff8e6;border:4px solid #0e1526;box-shadow:6px 6px 0 #0e1526;padding:18px;max-width:420px;width:100%;display:flex;flex-direction:column;gap:10px;color:#0e1526">'+
    '<b id="cesNameT" style="font-size:1.25rem">'+T.h+'</b><span style="font-size:.95rem">'+T.p+'</span>'+
    '<input id="cesNameIn" maxlength="20" autocomplete="off" required style="font:inherit;font-size:16px;padding:10px;border:3px solid #0e1526;background:#fff;color:#0e1526" placeholder="'+T.ph+'">'+
    '<span style="font-size:.85rem;font-weight:700">'+T.n+'</span>'+
    '<button type="submit" style="font:inherit;font-weight:800;padding:12px;border:3px solid #0e1526;background:#d2372f;color:#fff;cursor:pointer;min-height:44px">'+T.b+'</button></form>';
  document.body.appendChild(d);
  var others=[]; Array.prototype.forEach.call(document.body.children,function(el){ if(el!==d&&!el.inert){ el.inert=true; others.push(el); } });
  d.querySelector('form').onsubmit=function(e){ e.preventDefault(); var v=d.querySelector('#cesNameIn').value.trim().slice(0,20); if(!v){ d.querySelector('#cesNameIn').focus(); return; }
    LS('ces_sname',v); others.forEach(function(el){ el.inert=false; }); d.remove();
    try{ if(typeof window.cesSetName==='function') window.cesSetName(v); }catch(x){}
    sync(); };
  setTimeout(function(){ try{ d.querySelector('#cesNameIn').focus(); }catch(e){} },80); }

function sync(){ var n=sname(); if(n&&LS('ces_sname_sent')!==n){ LS('ces_sname_sent',n); log('name',{title:n}); } }
function init(){ hookLesson(); askName(); sync(); flush(); }
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',function(){ setTimeout(init,50); }); else setTimeout(init,50);
window.addEventListener('load',function(){ hookLesson(); });
window.CESTRACK={log:log,flush:flush,sid:sid,sync:sync};
})();
