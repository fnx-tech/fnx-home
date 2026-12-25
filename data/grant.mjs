// node grant.mjs <base> <space>: makes the Space, its list, roles, editor and public key; then checks what each can do.
import fs from 'node:fs'; import crypto from 'node:crypto';
const [,, B, SPACE]=process.argv, ENV='/fenix/fnx-home/.server.env', LIST='exams', t=fs.readFileSync(ENV,'utf8'); const g=k=>t.match(new RegExp('^'+k+'=(.*)$','m'))?.[1].trim();
const pw=()=>crypto.randomBytes(24).toString('base64url'); const say=(n,ok,x='')=>{console.log(ok?'ok  ':'BAD ',n,x)};
const client=root=>{const jar={};let csrf='';const f=async(p,o={})=>{const r=await fetch(B+root+p,{redirect:'manual',...o,headers:{Cookie:Object.entries(jar).map(([k,v])=>k+'='+v).join('; '),...(o.headers??{})}});for(const c of r.headers.getSetCookie()){const [kv]=c.split(';');const i=kv.indexOf('=');jar[kv.slice(0,i)]=kv.slice(i+1)}return r};
 const post=async(p,b)=>{const r=await f(p,{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-TOKEN':csrf},body:JSON.stringify(b)});const x=await r.text();let j;try{j=JSON.parse(x)}catch{}return{s:r.status,j,x:x.slice(0,200)}};
 const login=async(u,p)=>{csrf=(await(await f('/auth/login')).text()).match(/csrf: "([^"]+)"/)?.[1]??'';const r=await post('/auth/check',{auth:{user:u,password:p},csrf});if(!r.j?.success)return false;const h=await(await f('/')).text();csrf=h.match(/data-csrf="([^"]+)"/)?.[1]??csrf;return true};
 return{f,post,login,csrf:()=>csrf}};
const master=client(''); say('master login',await master.login(g('DATA_ADMIN_USER'),g('DATA_ADMIN_PASS')));
const adminPw=pw(), editorPw=pw(), key=crypto.randomBytes(20).toString('hex'), mail=g('ADMIN_EMAIL');
let r=await master.post('/system/spaces/create',{space:{name:SPACE,options:{user:'fenix',password:adminPw,email:mail,group:null,datastorage:{type:'mongolite',server:'',database:''}}}}); say('space made',r.j?.success,r.j?.success?'':r.s+' '+r.x);
if(!r.j?.success) process.exit(1);
if(process.argv[4]) fs.appendFileSync(ENV,`\n# Cockpit Space ${SPACE}\nDATA_SPACE_ADMIN_PASS=${adminPw}\nDATA_SPACE_EDITOR_PASS=${editorPw}\nDATA_SPACE_READ_KEY=${key}\n`);
const a=client('/:'+SPACE); say('default admin/admin refused',!(await client('/:'+SPACE).login('admin','admin'))); say('space admin login',await a.login('fenix',adminPw));
const field=name=>({name,type:'text',label:name,info:'',group:'',i18n:false,required:true,multiple:false,meta:{},opts:{}});
r=await a.post('/content/models/save',{model:{name:LIST,label:'Exams',info:'',type:'collection',group:'',color:null,revisions:false,fields:['course','date','time','hall'].map(field),preview:[],meta:null}}); say('list made',r.j?.name===LIST,r.s);
const P=(...n)=>Object.fromEntries(n.map(x=>[x,true])); const c=x=>`content/${LIST}/${x}`;
r=await a.post('/system/users/roles/save',{role:{appid:'editor',name:'Editor',info:'',permissions:P(c('read'),c('create'),c('update'),c('delete'),c('publish'),'assets/upload','assets/edit','assets/delete')}}); say('editor role',r.j?.appid==='editor',r.s);
r=await a.post('/system/users/roles/save',{role:{appid:'reader',name:'Reader',info:'',permissions:P(c('read'))}}); say('reader role',r.j?.appid==='reader',r.s);
r=await a.post('/system/users/save',{user:{active:true,user:'editor',name:'Editor',email:'editor@fnx.tools',password:editorPw,role:'editor',i18n:'en'}}); say('editor made',r.j?.user==='editor',r.s+(r.j?.error??''));
r=await a.post('/system/api/save',{key:{key,name:'read',role:'reader',meta:{}}}); say('read key made',r.j?.role==='reader',r.s+(r.j?.error??''));
const e=client('/:'+SPACE); say('editor login',await e.login('editor',editorPw));
for(const x of [['Course 1','2030-01-15','09:00','Hall 1'],['Course 2','2030-01-17','11:00','Hall 2']]){r=await e.post('/content/models/saveItem/'+LIST,{item:{course:x[0],date:x[1],time:x[2],hall:x[3],_state:1}});say('row by editor',r.j?._state===1,r.s+' state '+r.j?._state)}
r=await e.post('/content/models/saveItem/'+LIST,{item:{course:'Draft',date:'2030-01-19',time:'10:00',hall:'Hall 3'}}); say('row without a state is a draft',r.j?._state===0,'state '+r.j?._state); const draft=r.j?._id;
for(const p of ['/system/settings','/system/users','/system/users/roles','/system/api','/system/logs','/finder','/system/spaces','/content/models/create']){const q=await e.f(p);say('editor kept out of '+p,[401,403,404].includes(q.status),q.status)}
r=await e.post('/content/models/save',{isUpdate:true,model:{name:LIST,type:'collection',fields:[]}}); say('editor cannot change the list',r.s>=400,r.s);
r=await e.post('/system/buckets/api/test',{cmd:'upload',path:'/'}); say('editor kept out of buckets',r.s===401,r.s);
r=await e.post('/system/users/save',{user:{active:true,user:'x',name:'x',email:'x@fnx.tools',password:'x',role:'admin'}}); say('editor cannot make an account',r.s>=400,r.s);
const up=async(name,body,type)=>{const d=new FormData();d.append('files[]',new Blob([body],{type}),name);const q=await e.f('/assets/upload',{method:'POST',headers:{'X-CSRF-TOKEN':e.csrf()},body:d});const x=await q.text();let j;try{j=JSON.parse(x)}catch{}return j?.assets?.[0]??null};
for(const [n,b] of [['x.php','<?php echo 1;'],['x.html','<script>1</script>'],['x.php.jpg','<?php echo 1;'],['.htaccess','Options +Indexes'],['x.js','alert(1)'],['x.css','a{}'],['big.txt','a'.repeat(2.2e6)]]) say('upload refused '+n,!(await up(n,b,'text/plain')));
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64'); const pic=await up('ok.png',png,'image/png'); say('a picture is taken',!!pic);
const svg=await up('x.svg','<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><rect width="1" height="1" onload="alert(1)"/></svg>','image/svg+xml'); if(svg){const x=await(await fetch(`${B}/:${SPACE}/storage/uploads${svg.path}`)).text();say('svg cleaned',!/script|onload/i.test(x)&&x.includes('<svg'),x.slice(0,60).replace(/\n/g,' '))}else say('svg refused',true);
if(pic){await e.post('/assets/update',{asset:{_id:pic._id,path:'/../../config/config.php'}});const q=await e.f('/assets/replace',{method:'POST',headers:{'X-CSRF-TOKEN':e.csrf()},body:(()=>{const d=new FormData();d.append('assetId',pic._id);d.append('files[]',new Blob([png],{type:'image/png'}),'b.png');return d})()});say('replace with a climbing path does not delete the config',(await fetch(`${B}/:${SPACE}/auth/login`)).status===200&&(await client('/:'+SPACE).login('editor',editorPw)),q.status)}
const api=(k,o={})=>fetch(`${B}/:${SPACE}/api/content/items/${LIST}`,{...o,headers:{Origin:'null',...(k?{'api-key':k}:{}),...(o.headers??{})}});
let q=await api(); say('no key: refused',[401,403,412].includes(q.status),q.status); q=await api(key); let j=await q.json(); say('read key reads the two published rows',Array.isArray(j)&&j.length===2,q.status+' '+(j.length??JSON.stringify(j)));
say('CORS',q.headers.get('access-control-allow-origin')==='*'&&q.headers.get('access-control-allow-credentials')==='false',q.headers.get('access-control-allow-credentials'));
q=await api(null,{method:'OPTIONS',headers:{'Access-Control-Request-Method':'GET','Access-Control-Request-Headers':'api-key'}}); say('preflight',q.status===200&&q.headers.get('access-control-allow-origin')==='*',q.status);
q=await fetch(`${B}/:${SPACE}/api/content/item/${LIST}`,{method:'POST',headers:{'api-key':key,'Content-Type':'application/json'},body:JSON.stringify({data:{course:'no',_state:1}})}); say('read key cannot write',q.status>=400,q.status);
for(const p of ['config/config.php','storage/data/content.sqlite','storage/data/']){const z=await fetch(`${B}/.spaces/${SPACE}/${p}`);const y=await fetch(`${B}/:${SPACE}/${p}`,{redirect:'manual'});say('hidden '+p,z.status>=400&&(y.status>=300||!(await y.clone().text()).includes('sec-key')),z.status+'/'+y.status)}
if(draft) await e.post('/content/collection/remove/'+LIST,{ids:[draft]}); for(const s of [pic,svg]) if(s) await e.post('/assets/remove',{assets:[s]});
const times=[];for(let i=0;i<5;i++){const s=performance.now();await(await api(key)).text();times.push(Math.round(performance.now()-s))}console.log('read times ms',times.join(' '));
