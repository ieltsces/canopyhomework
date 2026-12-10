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

/* ---------- ask the name once (top page only) ---------- */
function askName(){
  if(!top_||sname()||LS('ces_sname_skip')==='1'||!document.body) return;
  var d=document.createElement('div'); d.id='cesNameAsk';
  d.setAttribute('style','position:fixed;inset:0;z-index:99999;background:rgba(14,21,38,.7);display:flex;align-items:center;justify-content:center;padding:16px;font-family:inherit');
  d.innerHTML='<form style="background:#fff8e6;border:4px solid #0e1526;box-shadow:6px 6px 0 #0e1526;padding:18px;max-width:420px;width:100%;display:flex;flex-direction:column;gap:10px">'+
    '<b style="font-size:1.2rem" data-vi="Tên của con là gì?" data-en="What is your name?"></b>'+
    '<span style="font-size:.9rem" data-vi="Cô sẽ xem được bài con làm. Con ghi tên (và lớp) nhé." data-en="Your teacher can see your work. Please write your name (and class)."></span>'+
    '<input id="cesNameIn" maxlength="40" autocomplete="off" style="font:inherit;font-size:1.1rem;padding:10px;border:3px solid #0e1526;background:#fff" placeholder="">'+
    '<div style="display:flex;gap:8px"><button type="submit" style="flex:1;font:inherit;font-weight:800;padding:10px;border:3px solid #0e1526;background:#d2372f;color:#fff;cursor:pointer" data-vi="Bắt đầu" data-en="Start"></button>'+
    '<button type="button" id="cesNameSkip" style="font:inherit;padding:10px;border:3px solid #0e1526;background:#fff;cursor:pointer" data-vi="Để sau" data-en="Later"></button></div></form>';
  document.body.appendChild(d);
  var en=LS('ces_lang')==='en';
  d.querySelectorAll('[data-vi]').forEach(function(x){ x.textContent=en?x.dataset.en:x.dataset.vi; });
  d.querySelector('#cesNameIn').placeholder=en?'Name · class':'Tên · lớp';
  d.querySelector('form').onsubmit=function(e){ e.preventDefault(); var v=d.querySelector('#cesNameIn').value.trim(); if(!v) return; LS('ces_sname',v.slice(0,40)); d.remove(); log('name',{title:v}); };
  d.querySelector('#cesNameSkip').onclick=function(){ d.remove(); };
  setTimeout(function(){ try{ d.querySelector('#cesNameIn').focus(); }catch(e){} },100); }

function init(){ hookLesson(); askName(); flush(); }
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',function(){ setTimeout(init,50); }); else setTimeout(init,50);
window.addEventListener('load',function(){ hookLesson(); });
window.CESTRACK={log:log,flush:flush,sid:sid};
})();
