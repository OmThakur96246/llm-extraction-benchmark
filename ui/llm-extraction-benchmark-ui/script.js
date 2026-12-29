{
const $=i=>document.getElementById(i),esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt()+';');
const F=['role','company','location','skills','min_experience_years','salary'],L={role:'Role',company:'Company',location:'Location',skills:'Skills',min_experience_years:'Min. experience',salary:'Salary'};
const S={ok:'✓ Correct',wrong:'✕ Wrong',missing:'– Missed',invented:'+ Invented',invalid:'! Invalid JSON'};
/* ---------- sample data (made up) ---------- */
const G=[
["URGENT HIRING!! Python Developer @ Bluekite Labs, Pune. 3+ yrs exp. Django, PostgreSQL, Docker must. CTC 12-15 LPA. Immediate joiners preferred!!!",["Python Developer","Bluekite Labs","Pune",["Python","Django","PostgreSQL","Docker"],3,"12-15 LPA"]],
["We're Fernwood Analytics and we're growing. Looking for a Data Analyst (Mumbai, hybrid). You know SQL and Power BI inside out. Freshers welcome. Pay is competitive.",["Data Analyst","Fernwood Analytics","Mumbai",["SQL","Power BI"],0,null]],
["Role - ML Engineer\nLoc - Bengaluru / Remote\nExp - min 4 yrs\nPyTorch | AWS | Kubernetes\nTinroof AI is a Series A startup. Salary discussed at interview.",["ML Engineer","Tinroof AI","Bengaluru / Remote",["PyTorch","AWS","Kubernetes"],4,null]],
["Frontend dev needed for a 6 month contract. React + TypeScript. Our client is a leading bank in Hyderabad. 80k per month. 2 years minimum.",["Frontend Developer",null,"Hyderabad",["React","TypeScript"],2,"80k per month"]],
["Quillmark is hiring its first DevOps Engineer. Terraform, GCP, GitHub Actions. We care about what you've built, not years on a CV. Fully remote. Rs 25-30 LPA.",["DevOps Engineer","Quillmark","Remote",["Terraform","GCP","GitHub Actions"],null,"25-30 LPA"]],
["Backend Engineer (Go) - Saffron Pay - Chennai\nBuild payment APIs in Go and Redis. Kafka is a plus, not needed on day one. 5+ years. 28 LPA fixed.",["Backend Engineer","Saffron Pay","Chennai",["Go","Redis","Kafka"],5,"28 LPA"]],
["Hiring interns! AI Intern at Paperboat Robotics, Pune office. Python, OpenCV. Stipend 20k per month. Final year students can apply.",["AI Intern","Paperboat Robotics","Pune",["Python","OpenCV"],null,"20k per month"]],
["Senior QA Engineer wanted. Selenium, Java, Jenkins. 6 to 9 years. Location: Noida (moved from Gurugram last year). Company: Larkspur Systems.",["Senior QA Engineer","Larkspur Systems","Noida",["Selenium","Java","Jenkins"],6,null]],
["Know someone great with Figma? Orbit & Oak needs a Product Designer in Mumbai. Figma, prototyping, user research. 3 yrs+. 18 LPA.",["Product Designer","Orbit & Oak","Mumbai",["Figma","Prototyping","User research"],3,"18 LPA"]],
["Data Engineer, 4-6 yrs. Spark, Airflow, Snowflake. Work from anywhere in India. Up to 32 LPA. Apply: careers page of Northlane Data.",["Data Engineer","Northlane Data","Remote",["Spark","Airflow","Snowflake"],4,"Up to 32 LPA"]],
["Stealth startup. Founding engineer. TypeScript, Node.js, Postgres. Bengaluru, in office. Equity heavy. DM for details.",["Founding Engineer",null,"Bengaluru",["TypeScript","Node.js","Postgres"],null,null]],
["Support Engineer - night shift - Kolkata. Linux, networking basics, good English. 1 yr exp. 4.5 LPA + shift allowance. Harbourline Tech.",["Support Engineer","Harbourline Tech","Kolkata",["Linux","Networking"],1,"4.5 LPA"]]];
const O=(a)=>Object.fromEntries(F.map((f,i)=>[f,a[i]]));
const M=[["small-local","Small local model","Runs on your laptop",3.4,0,{1:{min_experience_years:null,salary:"Competitive"},2:{location:"Bengaluru",salary:"Discussed at interview"},3:{company:"Leading bank"},4:{min_experience_years:3},5:{skills:["Go","Redis"]},6:null,7:{location:"Gurugram"},8:{skills:["Figma"]},9:{location:"India",min_experience_years:6},10:{company:"Stealth startup",salary:"Equity"},11:{skills:["Linux","Networking","English"]}}],
["cheap-api","Cheap API model","API",.9,.00021,{1:{min_experience_years:null},3:{company:"Leading bank"},8:{skills:["Figma","Prototyping"]},9:{location:"India"},11:{skills:["Linux","Networking","English"]}}],
["large-api","Large API model","API",2.6,.0043,{5:{skills:["Go","Redis"]},9:{location:"India"}}]];
const sample={models:M.map(m=>({id:m[0],name:m[1],type:m[2]})),posts:G.map((g,i)=>({id:'post-'+(i+1),text:g[0],answer:O(g[1])})),
 predictions:M.flatMap(m=>G.map((g,i)=>({model_id:m[0],post_id:'post-'+(i+1),output:m[5][i]===null?null:{...O(g[1]),...m[5][i]},seconds:+(m[3]*(.8+(i*7%5)/10)).toFixed(2),cost_usd:m[4]})))};
/* ---------- scoring ---------- */
// Same rules as src/score.py. Change both together.
const norm=v=>String(v).toLowerCase().replace(/\s+/g,' ').trim();
const none=v=>v==null||(Array.isArray(v)?!v.some(x=>norm(x)):norm(v)==='');
function judge(f,a,o,text){ // a = correct answer, o = whole model output, inv = number of invented values
 if(!o)return{s:0,k:'invalid'};const b=o[f];
 const src=norm(text??''),skills=v=>new Set([].concat(v).map(norm).filter(Boolean));
 if(none(a))return none(b)?{s:1,k:'ok'}:{s:0,k:'invented',inv:f==='skills'?skills(b).size:1};
 if(none(b))return{s:0,k:'missing'};
 if(f==='skills'){const A=skills(a),B=skills(b),inv=[...B].filter(x=>!A.has(x)&&!src.includes(x)).length,hit=[...A].filter(x=>B.has(x)).length,s=2*hit/(A.size+B.size);
  return{s,k:s===1?'ok':inv?'invented':'wrong',inv,n:`${hit} of ${A.size} found, ${B.size-hit} extra`}}
 const same=f==='min_experience_years'?Number(a)===Number(b):norm(a)===norm(b);if(!same&&typeof b==='string'&&!src.includes(norm(b)))return{s:0,k:'invented',inv:1};return{s:+same,k:same?'ok':'wrong'}}
let D,R,own=false,live=false,cur=0;
function check(d){
 for(const k of['models','posts','predictions'])if(!Array.isArray(d?.[k])||!d[k].length)throw Error(`"${k}" must be a list with at least one item.`);
 if(d.models.some(m=>!m?.id))throw Error('Every model needs an "id".');
 if(d.posts.some(p=>!p?.id||!p.answer||typeof p.answer!=='object'))throw Error('Every post needs an "id" and an "answer".');
 const seen=new Set(d.predictions.map(p=>JSON.stringify([p?.model_id,p?.post_id]))),want=d.models.length*d.posts.length;
 const got=d.models.flatMap(m=>d.posts.map(p=>JSON.stringify([m.id,p.id]))).filter(k=>seen.has(k)).length;
 if(got<want)throw Error(`${want-got} predictions are missing. Every model needs one per post. For invalid JSON, set "output" to null.`);
 return d}
function score(d){
 const by=new Map(d.predictions.map(p=>[JSON.stringify([p.model_id,p.post_id]),p])),avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
 return d.models.map(m=>{const ps=d.posts.map(p=>{const r=by.get(JSON.stringify([m.id,p.id])),o=r.output&&typeof r.output==='object'&&!Array.isArray(r.output)?r.output:null;return{o,sec:Number(r.seconds)||0,cost:r.cost_usd===null?Infinity:Number(r.cost_usd)||0,j:Object.fromEntries(F.map(f=>[f,judge(f,p.answer[f],o,p.text)]))}});
  const cnt=k=>ps.reduce((n,p)=>n+F.filter(f=>p.j[f].k===k).length,0);
  return{id:m.id,name:String(m.name||m.id),type:String(m.type||''),ps,fields:Object.fromEntries(F.map(f=>[f,100*avg(ps.map(p=>p.j[f].s))])),acc:100*avg(ps.flatMap(p=>F.map(f=>p.j[f].s))),valid:100*avg(ps.map(p=>+!!p.o)),inv:ps.reduce((n,p)=>n+F.reduce((x,f)=>x+(p.j[f].inv||0),0),0),err:{wrong:cnt('wrong'),missing:cnt('missing'),invented:cnt('invented'),invalid:cnt('invalid')},sec:avg(ps.map(p=>p.sec)),cost:1000*avg(ps.map(p=>p.cost))}})}
/* ---------- drawing ---------- */
const usd=c=>c===0?'$0':'$'+c.toFixed(c<1?3:2).replace(/(\.\d\d)0$/,'$1'),pc=x=>x.toFixed(x%1<.05||x%1>.95?0:1)+'%';
const month=m=>m.cost/1000*vol(),vol=()=>Math.max(1,Math.min(1e9,Number($('vol').value)||1));
const money=c=>!isFinite(c)?'Unknown':c>=100?'$'+Math.round(c).toLocaleString('en-US'):usd(c);
const top=()=>[...R].sort((a,b)=>b.acc-a.acc||a.cost-b.cost);
const COL=[['name','Model',1],['acc','Fields correct',-1],['valid','Valid JSON',-1],['inv','Invented values',1],['sec','Seconds per post',1],['cost','Cost per month',1]];
let order={k:'acc',d:-1};
function choice(){const t=top(),best=t[0],tol=+$('tol').value;return{best,tol,pick:t.filter(m=>m.acc>=best.acc-tol-1e-9).sort((a,b)=>a.cost-b.cost||b.acc-a.acc)[0]}}
function lead(){
 const{best,tol,pick}=choice(),{k,d}=order,t=top().sort((a,b)=>d*(k==='name'?a.name.localeCompare(b.name):a[k]-b[k]));
 $('find').textContent=`${best.name} gets ${pc(best.acc)} of fields right`;
 $('tolv').textContent=tol+(tol===1?' point':' points');
 $('lead').tBodies[0].innerHTML=t.map(m=>`<tr class="${m===pick?'pick':''}"><th scope="row">${esc(m.name)}<span class="kind">${esc(m.type)}</span>${m===pick?'<span class="tag">Suggested pick</span>':''}</th><td class="acc" data-l="Fields correct"><b>${pc(m.acc)}</b><div class="bar" style="width:${m.acc}%"></div><td data-l="Valid JSON">${pc(m.valid)}<td data-l="Invented values">${m.inv}<td data-l="Seconds per post">${m.sec.toFixed(1)}<td data-l="Cost per month">${money(month(m))}</tr>`).join('');
 $('verdict').textContent=pick===best?`Use ${best.name}. No cheaper model is within ${tol} points of it.`:`Use ${pick.name}. It scores ${(+best.acc.toFixed(1)-pick.acc.toFixed(1)).toFixed(1)} points lower than ${best.name}${isFinite(best.cost)?` and saves ${money(month(best)-month(pick))} a month`:`, whose cost is unknown`}.`;
 plot()}
function heads(){$('lead').tHead.innerHTML='<tr>'+COL.map(([k,n])=>`<th scope="col" ${order.k===k?`aria-sort="${order.d>0?'ascending':'descending'}"`:''}><button data-k="${k}">${n}${order.k===k?(order.d>0?' ↑':' ↓'):''}</button></th>`).join('')+'</tr>'}
function plot(){
 const svg=$('sc'),W=svg.clientWidth,H=270;if(!W||!R)return;const{best,tol,pick}=choice(),ax=$('ax').value,x=m=>ax==='cost'?month(m):m.sec,seen=top().filter(m=>isFinite(x(m)));
 const l=44,r=14,t=12,b=34,lo=Math.max(0,Math.floor((Math.min(...R.map(m=>m.acc))-8)/10)*10),raw=Math.max(0,...seen.map(x))||1;
 const p=10**Math.floor(Math.log10(raw/3)),step=[1,2,5,10].map(n=>n*p).find(n=>raw/n<=4),mx=Math.max(raw*1.08,step);
 const X=v=>l+8+(W-l-r-8)*v/mx,Y=v=>t+(H-t-b)*(100-v)/(100-lo),ys=[];for(let v=lo;v<=100;v+=(100-lo)>50?20:10)ys.push(v);
 const xs=[];for(let i=0;i*step<=mx;i++)xs.push(i*step);const f=v=>ax==='cost'?money(+v.toPrecision(6)):+v.toPrecision(3)+'s',used=[];
 svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
 svg.innerHTML=`<rect class="ok" x="${l}" y="${Y(best.acc)-10}" width="${W-l-r}" height="${Y(Math.max(lo,best.acc-tol))-Y(best.acc)+10}"/>`+ys.map(v=>`<line class="gr" x1="${l}" x2="${W-r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${l-8}" y="${Y(v)+4}" text-anchor="end">${v}%</text>`).join('')+xs.map(v=>`<text x="${X(v)}" y="${H-10}" text-anchor="middle">${f(v)}</text>`).join('')+
 seen.map(m=>{const cx=X(x(m)),cy=Y(m.acc),end=cx>W*.6,n=m.name.length>24?m.name.slice(0,23)+'…':m.name,w=n.length*8,x0=end?cx-14-w:cx+14;let ty=cy+5;while(used.some(u=>Math.abs(u.y-ty)<18&&x0<u.x+u.w&&u.x<x0+w))ty+=18;used.push({x:x0,y:ty,w});
  return`<g role="button" tabindex="0" class="${m===pick?'on':''}" data-m="${R.indexOf(m)}" data-x="${cx}" data-y="${cy}" aria-label="${esc(m.name)}: ${pc(m.acc)} correct, ${money(month(m))} a month, ${m.sec.toFixed(1)} seconds per post"><circle cx="${cx}" cy="${cy}" r="22" fill="transparent"/><circle class="dot" cx="${cx}" cy="${cy}" r="8"/><text class="nm" x="${end?cx-14:cx+14}" y="${ty}" text-anchor="${end?'end':'start'}">${esc(n)}</text></g>`}).join('')}
function tip(e){const g=e.target.closest?.('g[data-m]');$('tip').hidden=!g;if(!g)return;const m=R[g.dataset.m],W=$('sc').clientWidth;
 $('tip').innerHTML=`<b>${esc(m.name)}</b>${pc(m.acc)} correct<br>${money(month(m))} a month<br>${m.sec.toFixed(1)} seconds per post`;
 $('tip').style.left=Math.max(0,Math.min(W-190,g.dataset.x-95))+'px';$('tip').style.top=(+g.dataset.y+22)+'px'}
function mid(){
 const t=top();$('heat').tHead.innerHTML='<tr><th>Field'+t.map(m=>`<th>${esc(m.name)}`).join('');
 $('heat').tBodies[0].innerHTML=F.map(f=>`<tr><th scope="row">${L[f]}</th>`+t.map(m=>{const v=m.fields[f],x=Math.min(100,(100-v)*2);return`<td><button data-m="${R.indexOf(m)}" data-f="${f}" aria-label="${esc(m.name)}, ${L[f]}: ${pc(v)} correct" style="background:color-mix(in oklab,var(--heat) ${x}%,var(--bg));${x>80?'color:#fff':''}">${pc(v)}</button>`}).join('')).join('');
 const mx=Math.max(1,...R.flatMap(m=>Object.values(m.err))),N={wrong:'Wrong value',missing:'Missed value',invented:'Invented value',invalid:'Invalid JSON'};
 $('errs').innerHTML=t.map(m=>`<div class="err"><b>${esc(m.name)}</b>${Object.keys(N).map(k=>`<button class="er" data-m="${R.indexOf(m)}" data-e="${k}" ${m.err[k]?'':'disabled'}><span>${N[k]}</span><i style="width:${100*m.err[k]/mx}%"></i><span>${m.err[k]}</span></button>`).join('')}</div>`).join('')}
const sel=()=>({ms:$('fm').value===''?R:[R[+$('fm').value]],fs:$('ff').value?[$('ff').value]:F,e:$('fe').value});
const miss=(i,q)=>q.ms.reduce((n,m)=>n+q.fs.filter(f=>{const k=m.ps[i].j[f].k;return k!=='ok'&&(!q.e||q.e==='any'||k===q.e)}).length,0);
let shown=[];
function posts(){
 const q=sel(),w=$('fq').value.trim().toLowerCase();shown=D.posts.map((_,i)=>i).filter(i=>(!q.e||miss(i,q))&&(!w||(D.posts[i].text+' '+Object.values(D.posts[i].answer).join(' ')).toLowerCase().includes(w)));if(!shown.includes(cur))cur=shown[0]??-1;
 const at=Math.max(0,shown.indexOf(cur)),from=Math.floor(at/100)*100;
 $('list').innerHTML=shown.slice(from,from+100).map(i=>{const n=miss(i,q);return`<button data-i="${i}" aria-current="${i===cur}">${esc(D.posts[i].answer.role||D.posts[i].id)}<small>${n?n+(n===1?' mistake':' mistakes'):'All correct'}</small></button>`}).join('');
 if(cur<0){$('post').innerHTML='<p>No posts match. Clear the search or choose “All posts”.</p>';return}
 const p=D.posts[cur],val=v=>none(v)?'<span class="mute">null</span>':esc([].concat(v).join(', '));
 $('post').innerHTML=`<div class="nav"><button id="prev" ${at?'':'disabled'}>Previous</button><span>${at+1} of ${shown.length}</span><button id="next" ${at<shown.length-1?'':'disabled'}>Next</button></div><p id="raw"></p><p id="hint" aria-live="polite"></p><table id="cmp"><thead><tr><th>Field<th>Correct answer${q.ms.map(m=>`<th>${esc(m.name)}`).join('')}</thead><tbody>${F.map(f=>`<tr data-f="${f}" class="${$('ff').value===f?'sel':''}"><th scope="row"><button>${L[f]}</button></th><td data-l="Correct answer">${val(p.answer[f])}</td>${q.ms.map(m=>{const r=m.ps[cur],j=r.j[f];return`<td data-l="${esc(m.name)}" class="${j.k==='ok'?'':'bad'}">${r.o?val(r.o[f]):''}<span class="st">${S[j.k]}${j.n&&j.k!=='ok'?' · '+j.n:''}</span></td>`}).join('')}</tr>`).join('')}</tbody></table>`;evidence($('ff').value||pin)}
/* ---------- find a field's answer in the original text ---------- */
let pin='';
function evidence(f){
 if(cur<0||!$('raw'))return;const p=D.posts[cur],text=String(p.text??''),a=f?p.answer[f]:null,vals=none(a)?[]:[].concat(a).map(String),hits=[],lost=[];
 for(const v of vals){const e=v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),m=[...text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])${e}(?![\\p{L}\\p{N}])`,'giu'))];m.length?m.forEach(x=>hits.push([x.index,x.index+x[0].length])):lost.push(v)}
 hits.sort((x,y)=>x[0]-y[0]);let out='',at=0;for(const[x,y]of hits)if(x>=at){out+=esc(text.slice(at,x))+'<mark>'+esc(text.slice(x,y))+'</mark>';at=y}
 $('raw').innerHTML=out+esc(text.slice(at));
 $('hint').textContent=!f?'':none(a)?`${L[f]}: the post doesn't state this, so the right answer is null.`:lost.length?`${L[f]}: “${lost.join('”, “')}” isn't written word for word. The model has to work it out.`:`${L[f]}: found in the text.`;
 for(const r of $('cmp').tBodies[0].rows)r.classList.toggle('ev',r.dataset.f===f)}
/* ---------- you against the models ---------- */
let game;
const typed=()=>Object.fromEntries(F.map(f=>[f,$('g-'+f).value]));
const parse=v=>Object.fromEntries(F.map(f=>{const x=(v[f]||'').trim();return[f,!x?null:f==='skills'?x.split(',').map(y=>y.trim()).filter(Boolean):f==='min_experience_years'?Number(x):x]}));
const mine=(i,v)=>{const o=parse(v);return Object.fromEntries(F.map(f=>[f,judge(f,D.posts[i].answer[f],o,D.posts[i].text)]))},mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
function deal(){const left=D.posts.map((_,i)=>i).filter(i=>i!==game?.i&&!game?.h.some(x=>x.i===i)),h=left.length?game?.h||[]:[],pool=left.length?left:D.posts.map((_,i)=>i);game={i:pool[Math.floor(Math.random()*pool.length)],v:{},done:false,h};play()}
function play(){
 const p=D.posts[game.i],j=game.done?mine(game.i,game.v):null,ph={skills:'Separate with commas',min_experience_years:'Years, 0 for freshers'};
 $('gpost').textContent=p.text??'';
 $('gfields').innerHTML=F.map(f=>{const a=p.answer[f];return`<label>${L[f]}<input id="g-${f}" ${f==='min_experience_years'?'type="number" min="0" step="any"':'type="text"'} placeholder="${ph[f]||''}" value="${esc(game.v[f]||'')}" ${j?'readonly':''}>${j?`<span class="${j[f].k==='ok'?'':'no'}">${S[j[f].k]}${j[f].k==='ok'?'':'. Answer: '+(none(a)?'not stated':esc([].concat(a).join(', ')))}</span>`:''}</label>`}).join('');
 $('gcheck').hidden=game.done;$('gnext').textContent=game.done?'Next post':'Skip post';
 const h=game.h;if(!h.length){$('gbars').innerHTML='';return}
 const rows=[{n:'You',s:mean(h.map(x=>x.s)),me:1},...R.map(m=>({n:m.name,s:mean(h.flatMap(x=>F.map(f=>m.ps[x.i].j[f].s)))}))].sort((a,b)=>b.s-a.s||(b.me||0)-(a.me||0));
 $('gbars').innerHTML=`<b>Score over ${h.length} post${h.length>1?'s':''}</b>`+rows.map(r=>`<div class="gb ${r.me?'me':''}"><span>${esc(r.n)}</span><i style="width:${100*r.s}%"></i><span>${pc(100*r.s)}</span></div>`).join('')}
function show(d,mine,fromRun=false){
 check(d);const r=score(d);D=d;R=r;own=mine;live=fromRun;$('ax').value=r.some(m=>m.cost>0)?'cost':'sec';notes();cur=Math.max(0,d.posts.findIndex((_,i)=>r.some(m=>F.some(f=>m.ps[i].j[f].k!=='ok'))));$('msg').textContent='';
 $('src').textContent=(mine?'':'Sample data, not real results · ')+`${d.posts.length} job post${d.posts.length===1?'':'s'}, ${d.models.length} model${d.models.length===1?'':'s'}`;
 $('fm').innerHTML='<option value="">All models</option>'+R.map((m,i)=>`<option value="${i}">${esc(m.name)}</option>`).join('');$('fe').value=$('ff').value=$('fq').value='';pin='';game=null;
 document.body.classList.add('grow');heads();lead();mid();posts();deal();setTimeout(()=>document.body.classList.remove('grow'),900)}
async function load(f){if(!f)return;try{show(JSON.parse(await f.text()),true)}catch(e){$('msg').textContent=`Couldn't load ${f.name}. ${e instanceof SyntaxError?"It isn't valid JSON.":e.message}`}}
/* ---------- notes under the title ---------- */
let W=null; // posts and answers from src/app.py. Stays null when the page is hosted without it.
function notes(){
 const n=D.posts.length,out=[],key=a=>JSON.stringify(F.map(f=>a?.[f]??null));
 if(own&&n<30)out.push(`Only ${n} post${n===1?' is':'s are'} scored so far, so one mistake moves a field by ${Math.round(100/n)} points. ${W?'<a href="#write">Write more answers</a> for a result you can trust.':''}`);
 if(live&&W&&(Object.keys(W.answers).length!==n||D.posts.some(p=>key(p.answer)!==key(W.answers[p.id]))))out.push(`Your answers changed after this run. To update the scores, <a href="#models">run the benchmark</a>.`);
 if(own&&D.skipped)for(const[m,why]of Object.entries(D.skipped))out.push(`<b>${esc(m)}</b> is not tested yet. ${esc(why)}.`);
 if(!own&&W)out.push(`There are no results yet. <a href="#models">Run the benchmark</a> to see yours.`);
 $('notes').innerHTML=out.map(t=>`<p>${t}</p>`).join('')}
/* ---------- write the correct answers (needs src/app.py) ---------- */
let wid,wdirty=false,wlast=null;
const WH={role:'Job title only, without words like “urgent”',company:'The company that is hiring',location:'City, region or “Remote”, without “hybrid”',skills:'One per line, including nice-to-haves',min_experience_years:'Lower number of a range. 0 if none is needed',salary:'Amount, currency and period, without bonus'};
const wnum=id=>'Post '+id.replace(/^p0*/,'');
const wfind=(t,v)=>new RegExp(v.trim().split(/\s+/).map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('\\s+'),'i').exec(t);
function wread(){const o=Object.fromEntries(F.map(f=>[f,$('w-'+f).value.trim()||null]));
 if(o.skills)o.skills=o.skills.split('\n').map(x=>x.trim()).filter(Boolean);if(o.min_experience_years!==null)o.min_experience_years=Number(o.min_experience_years);return o}
function wmark(){
 const t=W.posts[wid],a=wread(),hits=[];
 for(const f of F){if(f==='min_experience_years')continue;const lost=[];for(const v of[].concat(a[f]??[])){const m=wfind(t,v);m?hits.push([m.index,m.index+m[0].length]):lost.push(v)}
  $('wx-'+f).textContent=lost.length?`Not in the post word for word: ${lost.join(', ')}`:''}
 hits.sort((x,y)=>x[0]-y[0]||y[1]-x[1]);let out='',at=0;for(const[x,y]of hits)if(x>=at){out+=esc(t.slice(at,x))+'<mark>'+esc(t.slice(x,y))+'</mark>';at=y}
 $('wpost').innerHTML=out+esc(t.slice(at))}
function wopen(id){
 const ids=Object.keys(W.posts),done=ids.filter(i=>W.answers[i]).length,a=W.answers[id]||{};wid=id;wdirty=false;wlast=null;
 $('wcount').innerHTML=`<b>${done} of ${ids.length}</b> posts answered`;$('wmeter').firstChild.style.width=100*done/ids.length+'%';$('wname').textContent=wnum(id);$('wmsg').textContent='';
 $('wlist').innerHTML=ids.map(i=>`<button type="button" data-id="${esc(i)}" aria-current="${i===id}">${esc(wnum(i))}<small>${W.answers[i]?'Done':'To do'}</small></button>`).join('');
 $('wfields').innerHTML=F.map(f=>`<div><label for="w-${f}">${L[f]}</label><small class="mute" id="wh-${f}">${WH[f]}</small>${f==='skills'?`<textarea id="w-${f}" rows="4" aria-describedby="wh-${f} wx-${f}">${esc((a[f]||[]).join('\n'))}</textarea>`:`<input id="w-${f}" aria-describedby="wh-${f} wx-${f}" ${f==='min_experience_years'?'type="number" min="0" step="any"':''} value="${esc(a[f]??'')}">`}<small class="wx" id="wx-${f}"></small></div>`).join('');
 const b=$('wlist').querySelector('[aria-current=true]');$('wlist').scrollTop=b.offsetTop-$('wlist').clientHeight/2;wmark()}
$('wlist').onclick=e=>{const id=e.target.closest('button')?.dataset.id;if(id&&(!wdirty||confirm('This answer is not saved. Leave without saving?')))wopen(id)};
$('wform').oninput=()=>{wdirty=true;wmark()};
$('wform').addEventListener('focusin',e=>{if(e.target.matches('input,textarea'))wlast=e.target});
$('wpost').onmouseup=()=>{const t=getSelection().toString().trim();if(!t||!wlast)return;
 if(wlast.id==='w-skills')wlast.value=[wlast.value.trim(),t].filter(Boolean).join('\n');else if(wlast.type==='number'){if(isNaN(t))return;wlast.value=t}else wlast.value=t.replace(/\s+/g,' ');
 wdirty=true;wmark()};
$('wform').onsubmit=async e=>{e.preventDefault();const id=wid,answer=wread();$('wsave').disabled=true;$('wmsg').textContent='';
 try{const r=await fetch('api/answers',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,answer})});if(!r.ok)throw Error((await r.json()).error);
  W.answers[id]=answer;const ids=Object.keys(W.posts),at=ids.indexOf(id);wopen([...ids.slice(at+1),...ids.slice(0,at)].find(i=>!W.answers[i])||ids[(at+1)%ids.length]);notes();mdraw();$('w-role').focus({preventScroll:true});$('write').scrollIntoView()}
 catch(x){$('wmsg').textContent=`Not saved. ${x instanceof TypeError?'Is src/app.py still running?':x.message}`}
 $('wsave').disabled=false};
/* ---------- AI models: add, test, run (needs src/app.py) ---------- */
let AI=[],busy=false;
const api=async(path,body)=>{let r;try{r=await fetch('api/'+path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})}catch{throw Error('The app is not answering. Is src/app.py still running?')}
 if(r.status===404)throw Error('The app is running an older version. Press Ctrl+C in its terminal, start it again, then refresh this page');const d=await r.json();if(!r.ok)throw Error(d.error);return d};
let PV=[],found=[];
const mform=()=>({...Object.fromEntries(['url','key','model','name'].map(f=>[f,$('m-'+f).value.trim()])),provider:$('mprov').value});
function mstate(m){const r=own&&R.find(x=>x.id===m.name);return r?`${pc(r.acc)} of fields right`:own&&D.skipped?.[m.name]?'Last run: '+esc(D.skipped[m.name]):'Not run yet'}
async function mdraw(){AI=await api('models');PV=await api('providers');mprov();$('chave').hidden=!AI.some(m=>m.via==='Claude key');
 $('mlist').innerHTML=AI.map(m=>`<li><div><b>${esc(m.name)}</b><small class="mute">${esc(m.model)} · ${esc(m.via)}</small></div><span>${mstate(m)}</span>${m.custom?`<button type="button" data-n="${esc(m.name)}" aria-label="Remove ${esc(m.name)}">Remove</button>`:''}</li>`).join('');
 const n=W?Object.keys(W.answers).length:0;$('mnote').textContent=`Sends the ${n} answered post${n===1?'':'s'} to each model. Saved replies are reused, so only new work takes time or costs money.`}
/* one button at a time shows that it is working */
async function during(b,text,job){if(b.disabled)return;const old=b.textContent;b.disabled=true;b.textContent=text;try{await job()}finally{b.disabled=false;b.textContent=old}}
const mres=(ok,html)=>{$('mres').className='res '+(ok?'good':'fail');$('mres').innerHTML=html};
for(const[b,i]of[['mshow','m-key'],['cshow','c-key']])$(b).onclick=()=>{const k=$(i),on=k.type==='password';k.type=on?'text':'password';$(b).textContent=on?'Hide':'Show';$(b).setAttribute('aria-pressed',on)};
/* the form changes with the provider: only LiteLLM and Other need a URL */
function mprov(){const s=$('mprov');if(s.options.length===3)s.options[1].insertAdjacentHTML('afterend',PV.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join(''));
 const v=s.value,p=PV.find(x=>x.id===v),a=$('mget').firstChild,link=p?.keys||(v==='claude'?'https://platform.claude.com':'');
 $('cform').hidden=v!=='claude';$('mform').hidden=v==='claude';$('murl').hidden=!!p;$('mget').hidden=!link;a.href=link;a.textContent=`Get your ${p?.name||'Claude'} API key`;
 $('ml-url').textContent=v==='other'?'URL':'LiteLLM URL';$('m-url').placeholder=v==='other'?'https://example.com/v1':'https://your-litellm-url';$('mh-url').textContent=v==='other'?'The part before /chat/completions.':'Leave the URL and key empty to use the ones in .env.';
 $('mh-key').textContent=p?.saved?`Leave empty to use your saved ${p.name} key.`:'Saved only on this computer, in a file Git ignores.'}
/* many keys show where they come from, so pick that provider when one is pasted */
const KEYS=[['sk-or-','openrouter'],['sk-ant-','claude'],['sk-proj-','openai'],['gsk_','groq'],['AIza','gemini'],['xai-','xai']];
function guess(){const key=$('m-key').value.trim(),to=KEYS.find(([start])=>key.startsWith(start))?.[1],s=$('mprov');
 if(!to||s.value===to||$('m-url').value.trim()||![...s.options].some(o=>o.value===to))return;
 s.value=to;s.onchange();const box=$(to==='claude'?'c-key':'m-key');box.value=key;box.focus();
 if(to!=='claude')$('mfound').textContent=`This looks like a key from ${s.selectedOptions[0].text}, so that provider is now chosen.`}
$('mprov').onchange=()=>{mlistoff();for(const f of['m-url','m-key','m-model'])$(f).value='';if(!$('m-name').dataset.own)$('m-name').value='';$('mres').innerHTML='';$('mres').className='res';mprov()};
/* a Claude key: test and connect Haiku and Opus together */
const cres=(ok,html)=>{$('cres').className='res '+(ok?'good':'fail');$('cres').innerHTML=html},price=c=>c===null?'cost unknown':c===0?'cost reported as $0':`cost $${c.toPrecision(2)}`;
$('cform').oninput=()=>{$('cres').innerHTML='';$('cres').className='res'};
$('ctest').onclick=()=>during($('ctest'),'Testing…',async()=>{cres(true,'<p>Sending one job post to each model. This can take up to two minutes.</p>');
 try{const{results}=await api('claude/test',{key:$('c-key').value});
  cres(results.every(t=>t.ok),results.map(t=>t.ok?`<p><b>✓ ${esc(t.name)} works.</b> ${t.seconds.toFixed(1)} seconds, ${price(t.cost)}${t.output?'':', but the reply was not valid JSON'}.</p>`:`<p><b>✕ ${esc(t.name)}: ${esc(t.reason)}</b></p><details><summary>Technical details</summary><p>${esc(t.detail)}</p></details>`).join(''))}
 catch(e){cres(false,`<p><b>✕ ${esc(e.message)}</b></p>`)}});
$('cform').onsubmit=e=>{e.preventDefault();during($('csave'),'Saving…',async()=>{try{await api('claude/save',{key:$('c-key').value});await mdraw();$('cform').reset();$('c-key').type='password';$('cshow').textContent='Show';cres(true,'<p><b>✓ Saved.</b> Haiku 5.5 and Opus 5.6 now use your Claude key. Choose Run benchmark to score them.</p>')}
 catch(x){cres(false,`<p><b>✕ ${esc(x.message)}</b></p>`)}})};
$('cremove').onclick=async()=>{if(!confirm('Remove the saved Claude key?'))return;try{await api('claude/remove',{});await mdraw();cres(true,'<p>Removed. Haiku 5.5 and Opus 5.6 use LiteLLM again.</p>')}catch(x){cres(false,`<p><b>✕ ${esc(x.message)}</b></p>`)}};
/* the model list belongs to one URL and key, so it goes away when either changes */
function mlistoff(){if(!$('mpick').hidden)$('m-model').value='';$('mpick').hidden=$('mfilter').hidden=true;$('mfilter').value='';$('m-model').hidden=false;$('mfound').textContent='';$('mfound').className=''}
/* long lists (OpenRouter has hundreds) get a filter box */
function mopts(){const w=$('mfilter').value.trim().toLowerCase(),now=$('m-model').value,hit=found.filter(m=>m.toLowerCase().includes(w));
 $('mpick').innerHTML=`<option value="">${w?`Choose from ${hit.length} match${hit.length===1?'':'es'}`:'Choose a model'}</option>${hit.map(m=>`<option>${esc(m)}</option>`).join('')}<option value="*">Type another name…</option>`;
 $('mpick').value=$('m-model').value=hit.includes(now)?now:''}
$('mform').oninput=e=>{if(e.target.id==='mfilter')mopts();if(e.target.id==='m-key')setTimeout(guess);$('mres').innerHTML='';$('mres').className='res';if(e.target.id==='m-url'||e.target.id==='m-key')mlistoff();
 if(e.target.id==='m-name')e.target.dataset.own=1;
 if(e.target.id==='mpick'){const other=e.target.value==='*';$('m-model').hidden=!other;$('m-model').value=other?'':e.target.value;if(other)$('m-model').focus()}
 if(!$('m-name').dataset.own)$('m-name').value=$('m-model').value.split('/').pop().slice(0,40)};
$('mfind').onclick=()=>during($('mfind'),'Testing key…',async()=>{const was=$('m-model').value;mlistoff();
 try{const{models,key_checked}=await api('models/find',mform()),n=models.length;
  $('mfound').textContent=(key_checked?'✓ Your key is accepted. ':'✓ Connected, but this server lists models without checking the key. ')+(n?`${n} model${n===1?'':'s'} loaded. Choose one below, then test it.`:'It lists no models, so type the name.');
  if(!n)return;const has=models.includes(was);found=models;$('m-model').value=was;mopts();$('mpick').hidden=false;$('m-model').hidden=true;$('mfilter').hidden=n<=15;if(!$('m-name').dataset.own&&!has)$('m-name').value='';$('mpick').focus()}
 catch(e){$('mfound').className='fail';$('mfound').textContent=`✕ ${e.message}.`}});
$('mtest').onclick=()=>during($('mtest'),'Testing…',async()=>{mres(true,'<p>Sending one job post to the model. This can take up to a minute.</p>');
 try{const t=await api('models/test',mform());
  if(!t.ok)return mres(false,`<p><b>✕ ${esc(t.reason)}</b></p><details><summary>Technical details</summary><p>${esc(t.detail)}</p></details>`);
  const show=v=>none(v)?'<span class="mute">null</span>':esc([].concat(v).join(', '));
  mres(!!t.output,t.output?`<p><b>✓ It works.</b> ${t.seconds.toFixed(1)} seconds, ${price(t.cost)}. It read post 1 like this:</p><dl>${F.map(f=>`<dt>${L[f]}</dt><dd>${show(t.output[f])}</dd>`).join('')}</dl>`
   :`<p><b>! Connected, but the reply was not valid JSON.</b> ${t.seconds.toFixed(1)} seconds, ${price(t.cost)}. You can still add it. The benchmark gives each post one retry.</p><p class="mute">It replied: ${t.text?esc(t.text):'(nothing)'}</p>`)}
 catch(e){mres(false,`<p><b>✕ ${esc(e.message)}</b></p>`)}});
$('mform').onsubmit=e=>{e.preventDefault();during($('madd'),'Adding…',async()=>{const f=mform();try{await api('models/add',f);$('mform').reset();await mdraw();delete $('m-name').dataset.own;$('m-key').type='password';$('mshow').textContent='Show';mlistoff();$('m-model').value='';mres(true,`<p><b>✓ ${esc(f.name)} is added.</b> Choose Run benchmark to score it.</p>`)}
 catch(x){mres(false,`<p><b>✕ ${esc(x.message)}</b></p>`)}})};
$('mlist').onclick=async e=>{const n=e.target.closest('button')?.dataset.n;if(!n||!confirm(`Remove ${n} and its saved key?`))return;try{await api('models/remove',{name:n});await mdraw()}catch(x){$('mrunerr').textContent=x.message}};
/* follow a run until it ends, then show the new scores */
async function follow(){if(busy)return;busy=true;$('mrun').disabled=true;$('mstop').hidden=false;$('mprog').hidden=$('mlogs').hidden=false;$('mrunerr').textContent='';let s;
 try{for(;;){s=await api('run');$('mlog').textContent=s.log.join('\n');
   const at=s.log.map(l=>l.match(/^(.*): post (\d+) of (\d+)$/)).filter(Boolean).pop(),i=at?AI.findIndex(m=>m.name===at[1]):-1;
   $('mnow').textContent=at?`${at[1]}: post ${at[2]} of ${at[3]}`:'Starting…';$('mprog').querySelector('i').style.width=(i<0?0:100*(i+(at[2]-1)/at[3])/AI.length)+'%';
   if(!s.running)break;await new Promise(r=>setTimeout(r,1000))}
  const saved=s.log.some(l=>l.startsWith('Saved results')),stopped=s.log.some(l=>l.startsWith('Stopped.'));
  if(saved){const d=await get('results.json');W=await get('api/data')||W;show(d,true,true);await mdraw()}
  $('mrunerr').textContent=saved?'':stopped?'Stopped. Finished replies are saved, so the next run continues from here.':'The run failed. Open the full log to see why.';
  $('mnow').textContent=saved?'Finished. The scores on this page are up to date.':'';$('mprog').hidden=!saved;$('mprog').querySelector('i').style.width='100%'}
 catch(e){$('mrunerr').textContent=e.message;$('mprog').hidden=true}
 busy=false;$('mrun').disabled=false;$('mstop').hidden=true}
$('mrun').onclick=async()=>{if(busy)return;try{await api('run/start',{});follow()}catch(e){$('mrunerr').textContent=e.message}};
$('mstop').onclick=()=>api('run/stop',{}).catch(e=>$('mrunerr').textContent=e.message);
addEventListener('beforeunload',e=>{if(wdirty)e.preventDefault()});
/* ---------- events ---------- */
$('ff').innerHTML='<option value="">All fields</option>'+F.map(f=>`<option value="${f}">${L[f]}</option>`).join('');
$('tol').oninput=$('vol').oninput=lead;$('ax').onchange=plot;$('fq').oninput=posts;for(const i of['fm','ff','fe'])$(i).onchange=posts;
$('file').onchange=e=>{load(e.target.files[0]);e.target.value=''};
addEventListener('dragover',e=>e.preventDefault());addEventListener('drop',e=>{e.preventDefault();load(e.dataTransfer.files[0])});
const jump=(m,f,e)=>{$('fm').value=m;$('ff').value=f;$('fe').value=e;$('fq').value='';posts();$('filters').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})};
$('heat').onclick=e=>{const b=e.target.closest('button');if(b)jump(b.dataset.m,b.dataset.f,'any')};
$('errs').onclick=e=>{const b=e.target.closest('button');if(b)jump(b.dataset.m,'',b.dataset.e)};
$('lead').tHead.onclick=e=>{const k=e.target.closest('button')?.dataset.k;if(!k)return;order={k,d:order.k===k?-order.d:COL.find(c=>c[0]===k)[2]};heads();lead();$('lead').tHead.querySelector(`[data-k=${k}]`).focus()};
$('sc').onpointerover=tip;$('sc').addEventListener('focusin',tip);$('sc').onpointerleave=()=>$('tip').hidden=true;$('sc').addEventListener('focusout',()=>$('tip').hidden=true);
const dot=e=>{const g=e.target.closest('g[data-m]');if(g){$('tip').hidden=true;jump(g.dataset.m,'','any')}};
$('sc').onclick=dot;$('sc').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();dot(e)}};
const ro=new ResizeObserver(plot);ro.observe($('sc'));
$('post').onpointerover=e=>{const r=e.target.closest('tr[data-f]');if(r&&e.pointerType==='mouse')evidence(r.dataset.f)};
$('post').addEventListener('pointerleave',()=>evidence($('ff').value||pin));
$('view').onkeydown=e=>{const id={ArrowLeft:'prev',ArrowRight:'next'}[e.key],b=id&&$(id);if(b&&!b.disabled){e.preventDefault();b.click()}};
$('gform').onsubmit=e=>{e.preventDefault();if(game.done)return;game.v=typed();game.done=true;const j=mine(game.i,game.v);game.h=[...game.h,{i:game.i,s:mean(F.map(f=>j[f].s))}];play();$('gnext').focus()};
$('gnext').onclick=()=>{deal();$('g-role').focus()};
$('list').onclick=e=>{const b=e.target.closest('button');if(b){const y=$('list').scrollTop;cur=+b.dataset.i;posts();$('list').scrollTop=y}};
$('post').onclick=e=>{const row=e.target.closest('tr[data-f]');if(row){pin=pin===row.dataset.f?'':row.dataset.f;evidence(pin);return}const d={prev:-1,next:1}[e.target.id];if(d){cur=shown[shown.indexOf(cur)+d];posts();$(e.target.id)?.focus()}};
const fmt=JSON.stringify({models:[{id:"small-local",name:"Your model name",type:"Local"}],posts:[{id:"post-1",text:"Hiring Python Developer...",answer:{role:"Python Developer",company:null,location:"Pune",skills:["Python","Django"],min_experience_years:3,salary:null}}],predictions:[{model_id:"small-local",post_id:"post-1",output:{role:"Python Developer",company:null,location:"Pune",skills:["Python"],min_experience_years:3,salary:null},seconds:2.1,cost_usd:0}]},null,2);
$('fmt').textContent=fmt;
$('copy').onclick=async e=>{const b=e.target;try{await navigator.clipboard.writeText(fmt);b.textContent='Copied'}catch{getSelection().selectAllChildren($('fmt'));b.textContent='Selected, now copy it'}setTimeout(()=>b.textContent='Copy format',2000)};
/* ---------- dark and light ---------- */
const root=document.documentElement,sys=matchMedia('(prefers-color-scheme:dark)'),isDark=()=>root.dataset.theme?root.dataset.theme==='dark':sys.matches;
const label=()=>$('theme').textContent=isDark()?'Light mode':'Dark mode';
try{const t=localStorage.getItem('theme');if(t==='dark'||t==='light')root.dataset.theme=t}catch{}
$('theme').onclick=()=>{root.dataset.theme=isDark()?'light':'dark';try{localStorage.setItem('theme',root.dataset.theme)}catch{}label()};
sys.addEventListener('change',label);new MutationObserver(label).observe(root,{attributes:true,attributeFilter:['data-theme']});label();
/* ---------- start ---------- */
const hot=window.claude?.hot;
const get=u=>fetch(u).then(r=>r.ok?r.json():null).catch(()=>null);
const start=async s=>{
 const saved=s?.d?null:await get('results.json')||await get('../../results/results.json');W=await get('api/data');
 show(sample,false);if(s?.d)try{show(s.d,true)}catch{}
 if(saved)try{show(saved,true,true)}catch(e){$('msg').textContent=`Couldn't load results.json. ${e.message}`}
 if(W){$('write').hidden=$('wlink').hidden=false;const ids=Object.keys(W.posts);wopen(ids.find(i=>!W.answers[i])||ids[0]);
  $('models').hidden=$('mlink').hidden=false;try{await mdraw();if((await api('run')).running)follow()}catch(e){$('msg').textContent=e.message+'.'}}
 if(s?.v){for(const[k,v]of Object.entries(s.v))$(k).value=v;cur=s.cur??0;order=s.order||order;heads();lead();posts();if(s.game){game=s.game;play()}}};
hot?.snapshot?.(()=>({d:own?D:null,cur,order,game:{...game,v:game.done?game.v:typed()},v:Object.fromEntries(['tol','vol','ax','fq','fm','ff','fe'].map(i=>[i,$(i).value]))}));
hot?.ready?hot.ready(start):start(hot?.data);
}
