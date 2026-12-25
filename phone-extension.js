// 三端扩展 | 来源：春山慕的二改柏柏小手机
// Requires LINE Phone, Tavern Helper and the companion player for song search.
(()=>{
'use strict';
const HOST_WIN=window.parent,host=HOST_WIN.document;
let doc,receive,disposed=false,version=0,undo=[],busy=false;
const sendToIframe=(action,payload)=>receive?.(action,payload);
const runtime={settings:{},generating:false};
const $=s=>HOST_WIN.jQuery(s);
async function dispatchToSillyTavern(text){
 const box=host.querySelector('#send_textarea');
 if(!box||busy)throw Error('not ready');
 box.value=runtime.settings.sendMode==='append'&&box.value?box.value+'\n'+text:text;
 box.dispatchEvent(new HOST_WIN.Event('input',{bubbles:true}));
 if(runtime.settings.sendMode!=='append')host.querySelector('#send_but').click();
}
function cloudParse(s,mine){
 const items=[];
 for(const m of s.matchAll(/^[ \t]*(?:[-*>] *)?【(?:推特|ins|Instagram)(私信|表情)】([^\r\n]+)/gm)){
 const text=m[2].trim();if(text)items.push({dm:true,mine,text,sticker:m[1]==='表情'})
 }
 for(const m of s.matchAll(/^[ \t]*(?:[-*>] *)?【云(私信|单曲|笔记)】([^\r\n]+)/gm)){
 const v=m[2].trim(),a=v.split('｜'),note=m[1]==='笔记',song=m[1]==='单曲';
 if(!v||/^\[(?:sticker|emoji|表情包)[-:：]/i.test(v))continue;
 items.push({cloudId:note?a[4]:song?a[2]:null,mine,note,title:note?a[0]:'',text:note?(a[1]||'').replaceAll('↵','\n'):song?'':v,song:note?a[2]||'':song?a[0]:'',artist:note?a[3]||'':song?a[1]||'':'',time:note?'音乐笔记':''})
 }
 return items
}
function cloudSend(p){
 const ack=error=>sendToIframe('cloudAck',{error});
 if(runtime.generating)return ack('角色正在回复，请稍后再发');
 const t=$('#send_textarea'),append=runtime.settings.sendMode==='append';
 if(!t.length||(!append&&!$('#send_but').length))return ack('未找到酒馆输入框');
 if(!append&&String(t.val()||'').trim())return ack('酒馆输入框已有草稿，请先处理');
 const clean=v=>String(v||'').replace(/[\r\n]+/g,'↵').replace(/[|｜]/g,'·').replace(/</g,'＜');
 const id=/^\d+$/.test(p.cloudId)?p.cloudId:'';
 const line=p.dm?(p.sticker?'【推特表情】':'【推特私信】')+clean(p.text):p.note?'【云笔记】'+[p.title,p.text,p.song,p.artist,id].map(clean).join('｜'):p.song?'【云单曲】'+clean(p.song)+'｜'+clean(p.artist)+'｜'+id:'【云私信】'+clean(p.text);
 const rule=p.dm?'（当前是Instagram私信，沿用推特私信格式。只扮演对方，逐条以【推特私信】开头。表情包单独写【推特表情】表情包名，仅使用已有表情包。不要发公开推文。）':'（网易云模拟：只扮演当前角色。每条回复独占一行，以【云私信】开头，分享歌用【云单曲】歌名｜歌手，发笔记用【云笔记】标题｜正文｜歌名｜歌手。允许纯文字笔记。不用表情包或微信标签。）';
 dispatchToSillyTavern(line+'\n'+rule).then(()=>{ack('');if(!append)setTimeout(()=>processAllMessages(),450)}).catch(()=>ack('发送失败，请重试'));
}

async function searchCloud(p){
 const id=p.id;let timer;
 try{
 const fn=HOST_WIN.__appleIslandCloudSearch;
 if(typeof fn!=='function')throw Error('请先启用灵动岛搜歌联动版');
 const tracks=await Promise.race([fn(p.keyword),new Promise((_,fail)=>timer=setTimeout(()=>fail(Error('搜索超时，请重试')),26000))]);
 sendToIframe('cloudResult',{id,tracks})
 }catch(e){sendToIframe('cloudResult',{id,error:String(e.message||'搜索失败')})}finally{clearTimeout(timer)}
}

// Optional per-character override. Replaying history also handles swipe/delete.
function pickAvatar(config,char,history,platform='wx'){
 if(!config||config.name!==char||!Array.isArray(config.avatars))return '';
 const allowed=new Map();
 for(const x of config.avatars){
  if(typeof x?.label!=='string'||!/^(?:data:image\/(?:png|webp|jpeg);base64,|https:\/\/)[^\s"'<>]+$/i.test(x.url||''))continue;
  allowed.set(x.id||x.label,x.url);
 }
 for(let i=history.length-1;i>=0;i--){
  const row=history[i];
  if(row.role!=='assistant'||row.is_hidden||(row.name&&row.name!==char))continue;
  const body=String(row.message||'').replace(/<think(?:ing)?>[\s\S]*?(?:<\/think(?:ing)?>|$)|\x60\x60\x60[\s\S]*?\x60\x60\x60|<wine>[\s\S]*?<\/wine>/gi,'');
  const commands=[...body.matchAll(/^\s*<!--\s*avatar:([^<>\r\n]{1,100}?)\s*-->\s*$/gm)];
  for(const m of commands.reverse()){
   const raw=m[1].trim(),prefix=raw.match(/^(wx|ins):/);
   if((prefix?.[1]||'wx')!==platform)continue;
   const label=raw.slice(prefix?.[0].length||0);
   if(config.accounts?.[platform]?.chat===HOST_WIN.SillyTavern.getContext().chatId&&config.accounts[platform].since>i)continue;
   if(label==='default')return '';
   if(allowed.has(label))return allowed.get(label);
  }
 }
 return '';
}
// Only override the configured contact's rendered avatar, never edit contacts.
function watchPortrait(document){
 let state=null;const changed=new Map(),labels=new Map();
 function reset(){
  for(const [img,[old,next]] of changed)if(img.getAttribute('src')===next)img.setAttribute('src',old);
  for(const [node,[old,next]] of labels)if(node.textContent===next)node.textContent=old;
  changed.clear();labels.clear()
 }
 function paint(){
  if(!state)return;
  const [original,wx,ins,real,wn,iname]=state;
  for(const map of [changed,labels])for(const node of map.keys())if(!node.isConnected)map.delete(node);
  if(original)for(const img of document.querySelectorAll('img[alt="头像"]')){
   const target=img.closest('#view-moments')?ins:wx;
   if(!target||target===original||img.getAttribute('src')!==original)continue;
   changed.set(img,[original,target]);img.setAttribute('src',target)
  }
  for(const n of document.querySelectorAll('#chat-header-title,#chats-list-container span.font-semibold.truncate,#view-home div.font-medium.truncate,#view-moments span.font-bold.truncate')){
   const alias=n.closest('#view-moments')?iname:wn;
   if(alias&&alias!==real&&!n.childElementCount&&n.textContent===real){labels.set(n,[real,alias]);n.textContent=alias}
  }
 }
 const obs=new MutationObserver(paint);
 obs.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});
 undo.push(()=>{obs.disconnect();reset()});
 return (...args)=>{if(state&&state.every((v,i)=>v===args[i]))return;reset();state=args;paint()}
}
const albumKey='LINE手机-头像库',guideKey='LINE手机-头像习惯';
let snapshot=null,pending=Promise.resolve(),editor=null;
function serialize(task){const job=pending.then(task);pending=job.catch(()=>{});return job}
function readAlbum(raw,char){
 const a=raw?JSON.parse(raw):{name:char,avatars:[]};
 if(a.name!==char||!Array.isArray(a.avatars))throw Error('头像库与当前角色不匹配');
 return a
}
function portraits(a,history){
 const result={};
 for(const k of ['wx','ins']){
 const acct=a?.accounts?.[k]||{};
 result[k]=a?(pickAvatar(a,a.name,history,k)||a.avatars.find(x=>(x.id||x.label)===acct.avatar)?.url||a.avatars[0]?.url||''):''
 }
 return result
}
function guide(a,current){
 const short=x=>String(x||'').replace(/[<>\r\n{}]/g,' ').slice(0,180);
 const line=x=>x?short(x.id||x.label)+' | '+short(x.label)+' | '+short(x.description):'原头像';
 const info=k=>{const p=a.accounts?.[k]||{};return (k==='wx'?'微信':'Instagram')+' · 昵称 '+short(p.nick||a.name)+' · ID '+short(p.handle||'未设置')+' · 当前头像：'+line(a.avatars.find(x=>x.url===current[k]))};
 return ['手机资料。'+short(a.preference),info('wx'),info('ins'),a.avatars.length?['共用头像库（编号 | 名称 | 描述）',...a.avatars.map(line),'平常沿用各自头像。想换时单独一行输出 <!--avatar:wx:编号--> 或 <!--avatar:ins:编号-->，替换为实际编号。只改变指定平台。'].join('\n'):''].join('\n')
}
async function writeEntries(name,entries,data){
 const changes=[],creates=[];
 for(const [key,content] of Object.entries(data)){
  const found=entries.find(x=>x.name===key);
  if(found){if(found.content!==content)changes.push({uid:found.uid,content})}
  else if(content)creates.push({name:key,enabled:key===guideKey,content,position:{type:'after_character_definition'},strategy:key===guideKey?{type:'constant'}:{type:'selective',keys:['__phone_local__']}})
 }
 if(creates.length)await createWorldbookEntries(name,creates);
 if(changes.length)await setLorebookEntries(name,changes)
}
function sameChat(s){
 const c=HOST_WIN.SillyTavern.getContext();
 return !disposed&&s.char===c.name2&&s.chat===c.chatId
}
async function commitAlbum(s,a){
 if(!sameChat(s)||(await getCharWorldbookNames('current')).primary!==s.name)throw Error('聊天已切换，请重新打开');
 const entries=await getWorldbook(s.name);
 const raw=entries.find(x=>x.name===albumKey)?.content||'';
 if(raw!==s.raw)throw Error('头像库已更新，请重新打开');
 const current=portraits(a,snapshot.history);
 const changes={[albumKey]:JSON.stringify(a),[guideKey]:guide(a,current)};
 const ce=entries.find(x=>x.name==='LINE手机-联系人与群聊');
 const people=JSON.parse(ce?.content||'{"contacts":[]}');
 const person=people.contacts?.find(x=>x.name===s.char);
 if(a.avatars.length&&!person)throw Error('请先在手机联系人添加当前角色');
 if(person&&(!person.avatar||s.album.avatars.some(x=>x.url===person.avatar)&&!a.avatars.some(x=>x.url===person.avatar))){
  person.avatar=a.avatars[0]?.url||'';
  changes[ce.name]=JSON.stringify(people)
 }
 if(!sameChat(s))throw Error('聊天已切换');
 await writeEntries(s.name,entries,changes)
}
async function scaledPhoto(file){
 if(!/^image\/(png|jpeg|webp|gif|avif)$/i.test(file.type))throw Error('请选择 JPG、PNG、WebP、GIF 或 AVIF');
 const img=await createImageBitmap(file);
 try{
 const canvas=document.createElement('canvas'),n=Math.min(img.width,img.height);
 canvas.width=canvas.height=Math.min(n,384);
 canvas.getContext('2d').drawImage(img,(img.width-n)/2,(img.height-n)/2,n,n,0,0,canvas.width,canvas.height);
 return canvas.toDataURL('image/webp',.85)
 }finally{img.close()}
}
function installAlbum(d,anchor){
 const button=d.createElement('button');button.type='button';button.textContent='头像库';button.style.cssText='font-size:13px;color:#23719b;font-weight:600;padding:5px;white-space:nowrap';anchor.before(button);
 const close=()=>{editor?.remove();editor=null};
 undo.push(()=>{close();button.remove();snapshot=null});
 button.onclick=async()=>{
 await processAllMessages();
 const s=snapshot;
 if(!s?.name||!s.album||!sameChat(s))return d.defaultView.alert('请检查当前主世界书及头像库的角色名');
 close();
 const a=JSON.parse(JSON.stringify(s.album)),list=a.avatars;
 for(const x of list)if(!x.id)x.id=x.label;
 const panel=d.createElement('div');editor=panel;
 panel.id='phone-album';d.body.append(panel);
 panel.innerHTML=`<style>
 #phone-album{position:fixed;inset:0;z-index:2147483600;background:#f0f5fb;color:#162e49;display:flex;flex-direction:column;padding: max(14px,env(safe-area-inset-top)) 13px 18px;font:14px/1.45 system-ui;text-align:left}
 #phone-album *{box-sizing:border-box} #phone-album button{border-radius:12px;background:white;color:#175f99;padding:8px 10px;font-weight:600;cursor:pointer}
 #phone-album .row{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin:5px 0}
 #phone-album .cards{flex:1;overflow:auto;min-height:0}
 #phone-album article{display:flex;gap:9px;padding:10px;border-radius:16px;background:white;margin:8px 0;align-items:center}
 #phone-album img{width:62px;height:62px;object-fit:cover;border-radius:18px;margin:4px auto}
 #phone-album input:not([type=checkbox]),#phone-album textarea{font:14px system-ui;background:#f5f8fb;border:1px solid #ccdbea;color:#183451;padding:7px;width:100%;border-radius:9px;margin:2px 0}
 #phone-album .save{background:#165da3;color:white;width:100%;padding:12px}
 #phone-album small{font-size:12px;color:#506883}
 #phone-album button:disabled{opacity:.55}
 </style><div class="row"><b style="font-size:18px;flex:1">角色头像库</b><button class="exit">取消</button></div>
 <small class="now"></small><div class="row"><button class="pick">＋ 多选图片</button><button class="link">粘贴链接</button><button class="all">全选</button><input type=file hidden multiple accept="image/png,image/jpeg,image/webp,image/gif,image/avif"></div>
 <div class="row"><input class="common" maxlength=160 style="flex:1;min-width:60px" placeholder="共同描述，追加到勾选项"><button class="apply">批量追加</button></div>
 <div class="cards"></div><div class="row"><small class="msg" role="status"></small></div><button class="save">全部保存</button>`;
 const q=t=>panel.querySelector(t),say=t=>q('.msg').textContent=t,chosen=new Set();
 a.accounts??={};
 const display=q('.now');
 for(const k of ['wx','ins']){
  const r=a.accounts[k]??={nick:s.char,handle:''};
  const row=d.createElement('div');row.className='row';
  row.innerHTML='<strong></strong><input style="flex:1;min-width:0" maxlength=32 placeholder="昵称"><input style="flex:1;min-width:0" maxlength=50 placeholder="ID">';
  row.querySelector('strong').textContent=k==='wx'?'微信':'ins';
  const [nick,id]=row.querySelectorAll('input');nick.value=r.nick||'';id.value=r.handle||'';
  nick.setAttribute('aria-label',k+' 昵称');id.setAttribute('aria-label',k+' ID');
  nick.oninput=()=>r.nick=nick.value.trim();id.oninput=()=>r.handle=id.value.trim().replace(/^@/,'');
  display.before(row)
 }
 display.textContent='共用图库 · 点下方平台按钮设置各自头像';
 const render=()=>{
 const selected=portraits(a,s.history);const area=q('.cards'),top=area.scrollTop;area.replaceChildren();
 for(const x of list){
 const item=d.createElement('article');
 item.innerHTML='<div style="text-align:center"><input type="checkbox" aria-label="选中"><img referrerpolicy="no-referrer"><small></small></div><div style="flex:1;min-width:0"><input placeholder="头像名称" maxlength="40"><textarea rows="2" maxlength="160" placeholder="描述画面、表情和氛围"></textarea><button style="color:#b74950;font-size:12px;padding:3px">移除</button></div>';
 const [check,title]=item.querySelectorAll('input'),desc=item.querySelector('textarea');
 item.querySelector('img').src=x.url;
 for(const k of ['wx','ins']){
 const set=d.createElement('button');set.textContent=(selected[k]===x.url?'✓ ':'')+(k==='wx'?'微信':'ins');set.className='set-'+k;
 set.style.cssText='padding:4px 7px;font-size:12px;background:'+(selected[k]===x.url?'#d0eaff':'#eef2f6');
 set.onclick=()=>{a.accounts[k].avatar=x.id;a.accounts[k].chat=s.chat;a.accounts[k].since=s.history.length;render()};
 item.lastElementChild.append(set)
 }
 check.checked=chosen.has(x);check.onchange=()=>{if(check.checked)chosen.add(x);else chosen.delete(x);count()};
 title.value=x.label;title.oninput=()=>x.label=title.value;
 desc.value=x.description||'';desc.oninput=()=>x.description=desc.value;
 item.querySelector('button').onclick=()=>{list.splice(list.indexOf(x),1);chosen.delete(x);render()};
 area.append(item)
 }
 area.scrollTop=top;count()
 };
 function count(){say('共 '+list.length+' 张 · 已选 '+chosen.size+' 张 · 保存后写入当前世界书')}
 function add(url,label){
 if(list.some(x=>x.url===url))return false;
 const x={id:'p'+crypto.getRandomValues(new Uint32Array(2)).join(''),url,label:label.slice(0,40),description:''};
 list.push(x);chosen.add(x);return true
 }
 const lock=b=>{for(const el of panel.querySelectorAll('button,input,textarea'))el.disabled=b};
 q('.exit').onclick=close;
 q('.all').onclick=()=>{if(chosen.size===list.length)chosen.clear();else list.forEach(x=>chosen.add(x));render()};
 q('.apply').onclick=()=>{
 const text=q('.common').value.trim();
 if(!chosen.size||!text)return say('先勾选头像并填写共同描述');
 const updates=[...chosen].map(x=>[x,[x.description,text].filter(Boolean).join('，')]);
 if(updates.some(([,v])=>v.length>160))return say('追加后描述超过160字，请缩短');
 updates.forEach(([x,v])=>x.description=v);q('.common').value='';render()
 };
 q('.link').onclick=()=>{
 const url=d.defaultView.prompt('粘贴 HTTPS 图片地址')?.trim();
 if(!url)return;
 if(!/^(?:data:image\/(?:png|webp|jpeg);base64,|https:\/\/)[^\s<>"']+$/i.test(url))return say('需要 HTTPS 图片地址');
 if(!add(url,'头像'+(list.length+1)))return say('这张图已在库中');
 render();q('.cards').scrollTop=q('.cards').scrollHeight
 };
 const picker=q('[type=file]');q('.pick').onclick=()=>picker.click();
 picker.onchange=async()=>{
 const files=[...picker.files];picker.value='';lock(true);chosen.clear();let failed=0;
 for(const [i,f] of files.entries()){
 say('处理图片 '+(i+1)+' / '+files.length);
 try{if(!add(await scaledPhoto(f),f.name.replace(/\.[^.]+$/,'')))failed++}catch{failed++}
 }
 render();lock(false);q('.cards').scrollTop=q('.cards').scrollHeight;
 if(failed)say('已添加 '+chosen.size+' 张，跳过重复或无法读取的图片 '+failed+' 张')
 };
 q('.save').onclick=async()=>{
 if(list.some(x=>!x.label.trim()))return say('请填好头像名称');
 if(new Set(list.map(x=>x.label.trim())).size!==list.length)return say('名称重复，请区分一下');
 lock(true);say('正在保存…');
 try{await serialize(()=>commitAlbum(s,a));if(editor===panel)close();await processAllMessages()}
 catch(e){lock(false);say('保存未完成：'+e.message)}
 };
 render()
 }
}

async function processAllMessages(){
 if(!receive||disposed)return;
 const v=++version;
 try{
 const name=(await getCharWorldbookNames('current')).primary;
 const entries=name?await getWorldbook(name):[];
 const entry=n=>entries.find(x=>x.name===n)?.content||'';
 const json=n=>{try{return JSON.parse(entry(n))}catch{return {}}};
 const people=json('LINE手机-联系人与群聊');
 const look=entries.find(x=>x.name.endsWith('-账号外观'));
 const visual=look?json(look.name):null;
 const ctx=HOST_WIN.SillyTavern?.getContext?.()||{};
 const char=ctx.name2||await triggerSlash('/pass {{char}}'),user=ctx.name1||await triggerSlash('/pass {{user}}');
 const stickers=[];
 for(const line of entry('LINE手机-表情包').split(/\r?\n/)){
 const m=line.trim().match(/^([^#].*?)--(https?:\/\/\S+)$/);
 if(m)stickers.push({label:m[1].trim(),src:m[2]});
 }
 const last=getLastMessageId();
 const history=last>=0?await getChatMessages('0-'+last):[];
 const raw=entry(albumKey);
 let album=null;
 try{album=readAlbum(raw,char)}catch{}
 const current=portraits(album,history),choice=current.wx,accounts=album?.accounts||{};
 const contact=people.contacts?.find(x=>x.name===char)?.avatar||'';
 const unique=contact&&contact!==people.userAvatar&&people.contacts.filter(x=>x.avatar===contact).length===1;
 const rows=history.flatMap(x=>cloudParse(String(x.message||'').replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi,''),x.role==='user'));
 if(v!==version||disposed)return;
 if(snapshot&&(snapshot.chat!==ctx.chatId||snapshot.char!==char||snapshot.name!==name)){editor?.remove();editor=null}
 const state={name,raw,album,history,char,chat:ctx.chatId,current,visual};
 snapshot=state;
 if(name&&album&&raw){
 const next=guide(album,current);
 if(next!==entry(guideKey))serialize(async()=>{
 if(snapshot!==state||!sameChat(state))return;
 const fresh=await getWorldbook(name);
 if(snapshot===state&&sameChat(state)&&fresh.find(x=>x.name===albumKey)?.content===raw)
 await writeEntries(name,fresh,{[guideKey]:next})
 }).catch(e=>console.warn('头像状态写入失败',e))
 }
 runtime.settings.sendMode=/发送模式\s*=\s*append/.test(entry('LINE手机-基本设置'))?'append':'normal';
 sendToIframe('syncFromST',{cloudScope:char+'|'+ctx.chatId,stickers,cloudRows:rows,sourceAvatar:unique?contact:'',choice,ins:current.ins,accounts,look:(current.ins||accounts.ins||visual?.name===char)?{...(visual?.name===char?visual:{}),insNick:accounts.ins?.nick||char,handle:accounts.ins?.handle||'',dm:current.ins||visual?.dm||contact}:null,charProfile:{name:char,avatar:choice||contact},userProfile:{name:user,avatar:people.userAvatar||''}});
 }catch(err){console.warn('三端扩展同步失败',err)}
}
function mount(document){
 const box=document.createElement('div');box.id='qian-addon';
 box.innerHTML="<style>\n\nnav .tab-btn,nav .ncTab{padding:4px 7px!important;flex:1}\n.ncTab{display:grid;justify-items:center;font-size:11px;color:#777}\n#view-chat #chat-header,#chat-input-bar{background:#f5f5f5!important;border-color:#ddd;color:#111!important}\n#chat-header-title{font-size:16px;text-align:center}\n#chat-messages .w-9,#chat-messages .w-9 img,#view-chats .rounded-full.overflow-hidden{border-radius:5px!important}\n#chat-messages :is(.bubble-sent,.bubble-received){border-radius:5px!important;padding:9px 12px;font-size:15px;line-height:1.45}\n#chat-messages .bubble-sent.has-tail:after,#chat-messages .bubble-received.has-tail:before{top:12px;bottom:auto;width:9px;height:9px;transform:rotate(45deg);border-radius:1px;clip-path:none}\n#chat-messages .bubble-sent.has-tail:after{right:-4px}\n#chat-messages .bubble-received.has-tail:before{left:-4px}\n#chat-input-bar .flex-1{border-radius:5px;background:white}\n#btn-input-mic{order:-1}#input-icons-expanded{order:2}#btn-input-camera,#btn-input-gallery,#btn-input-send svg{display:none}\n#btn-input-send{background:#07c160;color:white;border-radius:5px;padding:6px 10px}\n#btn-input-send:after{content:'发送'}\n#nc{position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;background:#f6f7fb;color:#212331;font:15px/1.5 system-ui,sans-serif}\n#nc [hidden],#nc[hidden]{display:none!important}\n#nc *{box-sizing:border-box;min-width:0}\n#nc button{cursor:pointer;line-height:1.4}\n#nc header,#nc footer,#nc .bar{display:flex;gap:9px;align-items:center;padding:10px 12px;flex:none}\n#nc header{justify-content:space-between;text-align:center;border-bottom:1px solid #e9eaf0}\n#nc small{display:block;font-size:11px;color:#888}\n#nc main{overflow:auto;flex:1;padding:12px 10px;overscroll-behavior:contain}\n#nc .chat{background:#edeef2}\n#nc footer{background:white;border-top:1px solid #eee}\n#nc input,#nc textarea{background:#fff;padding:10px;border:0;border-radius:10px;width:100%;outline:none;color:#222;margin-bottom:9px}\n#nc footer input{background:#f3f3f3;flex:1;border-radius:24px;margin:0}\n#nc .red{color:white;background:#fa424b;border-radius:22px;padding:7px 15px;font-weight:600;font-size:14px}\n#nc .red:disabled{opacity:.4}\n#nc .row{display:flex;gap:12px;margin:13px 0 21px;align-items:start}\n#nc .me{flex-direction:row-reverse}\n#nc .av{border-radius:50%;width:34px;height:34px;flex:none;background:linear-gradient(145deg,#1e3356,#8fa9be);color:white;display:grid;place-items:center;overflow:hidden}\n#nc .av img{width:100%;height:100%;object-fit:cover;grid-area:1/1}\n#nc .bubble{max-width:73%;background:white;position:relative;border-radius:8px;padding:8px 11px;overflow-wrap:anywhere;white-space:pre-line}\n#nc .bubble:before{content:'';background:inherit;position:absolute;width:10px;height:10px;top:13px;left:-5px;transform:rotate(45deg)}\n#nc .me .bubble{background:#36b7f6;color:white}\n#nc .me .bubble:before{right:-5px;left:auto}\n#nc .track{display:flex;align-items:center;text-align:left;background:#e9ebf0;color:#222;width:100%;padding:8px;gap:10px;border-radius:9px;margin:9px 0;overflow-wrap:anywhere}\n#nc .cover{display:grid;place-items:center;width:48px;height:48px;flex:none;border-radius:6px;color:white;font-size:22px}\n#nc .big{display:block;background:white;padding:10px;width:200px;margin:0}\n#nc .big .cover{width:100%;height:auto;aspect-ratio:1;margin-bottom:9px;font-size:36px}\n#nc article{flex:1;overflow-wrap:anywhere;white-space:pre-line}\n#nc .actions{display:flex;gap:16px;font-size:12px;color:#697080;margin-top:9px}\n#nc .large{font-size:24px}\n#nc #ncEmoji{padding:12px;background:white;font-size:23px;display:grid;grid-template-columns:repeat(6,1fr);gap:8px}\n#nc .hint{font-size:12px;text-align:center;color:#787c86;padding:14px}\n#nc.dm main{background:white}#nc.dm header{background:white}\n#nc.dm .bubble{background:#eff3f4;border-radius:18px}\n#nc.dm .me .bubble{background:#1d9bf0}\n#nc.dm .bubble:before{display:none}\n#nc.dm .red{background:#1d9bf0}\n#nc.dm #ncEmoji{max-height:215px;overflow:auto;grid-template-columns:repeat(4,1fr);font-size:11px}\n#nc.dm #ncEmoji img{width:100%;height:58px;object-fit:contain}\n#ncHits{max-height:185px;overflow:auto;font-size:13px}\n#view-chat{--line-chat-bg:#ededed;--sender-bubble:#95ec69}\n#chat-bg-layer.chat-bg-default-clouds{background:#ededed!important}\n#nc[hidden]{display:none!important}\n</style>\n<div id=\"nc\" hidden>\n<header><button class=\"large\" data-n=\"back\">‹</button><b id=\"ncTitle\"></b><button data-n=\"switch\"></button></header>\n<main id=\"ncList\"></main>\n<div id=\"ncEmoji\" hidden></div>\n<footer><input id=\"ncInput\" placeholder=\"发送消息\" maxlength=\"1500\"><button class=\"large\" data-n=\"emoji\">☺</button><button class=\"large\" data-n=\"music\">⊕</button><button id=\"ncSend\" class=\"red\" data-n=\"send\" disabled>发送</button></footer>\n<div class=\"bar\" id=\"ncBar\"><button data-n=\"chat\">私信</button><button data-n=\"notes\">笔记</button><button style=\"margin-left:auto\" class=\"red\" data-n=\"new\">＋ 写笔记</button></div>\n</div>";
 document.body.append(box);
 const button=document.querySelector('#btn-moments-style-settings');
 const rename=(el,label)=>{if(!el)return;const old=el.textContent;el.textContent=label;undo.push(()=>el.textContent=old)};
 for(const el of document.querySelectorAll('[data-tab="chats"] span,#view-chats h1'))rename(el,'微信');
 for(const el of document.querySelectorAll('[data-tab="moments"] span,#moments-header-feed>div:first-of-type'))rename(el,'Instagram');
 for(const el of document.querySelectorAll('#view-chat span,#view-chat h3'))if(el.textContent==='LINE 贴图')rename(el,'微信表情');
 function bridge(action,payload){
 if(action==='playMusicInIsland'){
 if(typeof HOST_WIN.__appleIslandPlaySharedTrack==='function')HOST_WIN.__appleIslandPlaySharedTrack(payload);else alert('请先启用 Apple Music 联动版')
 }else if(action==='cloudSend'){runtime.generating=busy;cloudSend(payload)}
 else if(action==='searchCloud')searchCloud(payload)
 }
 const $=s=>document.querySelector('#nc '+s),root=document.querySelector('#nc'),list=$('main'),input=$('input'),emoji=$('#ncEmoji');
const esc=v=>String(v||'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
let look=null,basePeer={},page='chat',rows=[],peer={},me={},scope='',draft={},waiting=false;

const av=p=>'<span class="av"><span style="grid-area:1/1">'+esc(Array.from(p.name||'云')[0])+'</span>'+(p.customAvatar||p.avatar?'<img onerror="this.remove()" src="'+esc(p.customAvatar||p.avatar)+'">':'')+'</span>';
function track(r,i,big=false){
 const hue=[...r.song].reduce((a,b)=>a+b.charCodeAt(0),0)%360;
 return '<button class="track '+(big?'big':'')+'" data-n="play" data-i="'+i+'"><span class="cover" style="background:radial-gradient(circle,#202135 12%,transparent 13%),linear-gradient(140deg,hsl('+hue+' 50% 58%),#17182d)">'+(/^https:\/\//.test(r.cover||'')?'<img style="grid-area:1/1;width:100%;height:100%;object-fit:cover;border-radius:6px" referrerpolicy="no-referrer" src="'+esc(r.cover)+'" onerror="this.remove()">':'')+'<span style="grid-area:1/1;text-shadow:0 1px 5px #000">▷</span></span><span><b>'+esc(r.song)+'</b><small>单曲 · '+esc(r.artist)+'</small></span></button><div class="actions"><button data-n="forward" data-i="'+i+'">转发私信</button><button data-n="quote" data-i="'+i+'">写笔记</button></div>'
}
const dmButton=document.createElement('button');
dmButton.textContent='ins 私信';dmButton.style.cssText='color:#168cd2;font-size:14px;font-weight:600';
document.querySelector('#btn-moments-style-settings').before(dmButton);
dmButton.onclick=()=>show('dm');installAlbum(document,dmButton);
let tracks=[],seq=0,stickers=[],selected=null,drafts={};
function sticker(text){
 const st=stickers.find(s=>s.label===text);
 return st?'<img style="max-width:115px;max-height:125px" referrerpolicy="no-referrer" src="'+esc(st.src)+'" alt="'+esc(text)+'">':'['+esc(text)+']'
}
function results(p){
 if(p.id!==seq||!$('#ncHits'))return;
 tracks=p.tracks||[];
 $('#ncHits').innerHTML=tracks.length?tracks.map((t,i)=>'<button data-n="pick" class="track" data-i="'+i+'">'+(/^https:\/\//.test(t.cover)?'<img style="width:42px;height:42px;object-fit:cover;border-radius:5px" referrerpolicy="no-referrer" src="'+esc(t.cover)+'">':'♫')+'<span>'+esc(t.song)+'<small>'+esc(t.artist)+'</small></span><span style="margin-left:auto;color:#e34">选用</span></button>').join(''):esc(p.error||'未搜到歌曲，可换关键词或手动填写')
}
function search(){
 const keyword=$('#ncQ').value.trim();if(!keyword)return;
 const id=++seq;
 $('#ncHits').textContent='正在灵动岛搜索…';
 bridge('searchCloud',{id,keyword});
 setTimeout(()=>{if(seq===id&&$('#ncHits')?.textContent==='正在灵动岛搜索…')results({id,error:'连接超时，请重新搜索'})},28000)
}

function show(next){
 drafts[page]=input.value;input.value=drafts[next]||'';input.oninput();
 const dm=next==='dm';peer=look?{name:dm?look.insNick:(look.nick||basePeer.name),avatar:dm?look.dm:look.music}:basePeer;root.classList.toggle('dm',dm);
 $('[data-n=music]').hidden=dm;
 $('[data-n=emoji]').textContent=dm?'贴图':'☺';
 $('[data-n=emoji]').style.fontSize=dm?'14px':'24px';
 if(dm)emoji.innerHTML=stickers.map((st,i)=>'<button data-n="st" data-i="'+i+'">'+sticker(st.label)+esc(st.label)+'</button>').join('')||'<div style="grid-column:1/-1">请先在微信添加表情包</div>';
 else emoji.innerHTML=faces;
 seq++;

 page=next;root.hidden=false;emoji.hidden=true;
 const chat=dm||page==='chat',notes=page==='notes',edit=page==='edit';
 list.className=chat?'chat':'';
 $('footer').hidden=!chat;$('#ncBar').hidden=!notes;
 $('#ncTitle').innerHTML=dm?esc(peer.name||'私信')+'<small>Instagram · 私信</small>':chat?esc(peer.name||'私信')+'<small>网易云音乐 · 私信</small>':notes?'关注 · 笔记':edit?'写笔记':'分享单曲';
 $('[data-n=switch]').textContent=dm?'关闭':chat?'笔记':notes?'私信':'取消';
 if(chat||notes){
 list.innerHTML=rows.map((r,i)=>{
 if(!!r.dm!==dm||!!r.note!==notes)return '';
 const p=r.mine?me:peer;
 return '<div class="row '+(chat&&r.mine?'me':'')+'">'+av(p)+(notes?'<article><b>'+esc(p.name)+'</b><small>'+esc(r.time)+'</small><div style="margin:12px 0;font-size:17px;font-weight:600">'+esc(r.title)+'</div>'+esc(r.text)+(r.song?track(r,i):'')+'</article>':r.sticker?sticker(r.text):r.song?'<div style="max-width:73%">'+track(r,i,true)+'</div>':'<div class="bubble">'+esc(r.text)+'</div>')+'</div>'
 }).filter(Boolean)[notes?'reverse':'slice']().join('')||'<div class="hint">'+(chat?'发一条私信吧':'还没有笔记，写下今天的心情吧')+'</div>';
 list.scrollTop=chat?list.scrollHeight:0;return
 }
 list.innerHTML=(edit?'<input id="nt" placeholder="添加标题（选填）" maxlength="80"><textarea id="nb" rows="7" placeholder="添加正文" maxlength="3000"></textarea>':'')+'<div style="margin:16px 0 8px">♫ '+(edit?'添加音乐（选填）':'音乐分享')+'</div><input id="ns" placeholder="歌曲名"><input id="na" placeholder="歌手"><button class="red" data-n="publish">'+(edit?'发布笔记':'发送给对方')+'</button>'+(edit?'':' <button data-n="convert">配文写笔记</button>')+'<p class="hint">发送到当前酒馆对话</p>';
 selected=draft;
 $('#ns').insertAdjacentHTML('beforebegin','<div style="display:flex;gap:8px;align-items:baseline"><input id="ncQ" placeholder="搜索歌曲、歌手" maxlength="120"><button class="red" data-n="search" style="flex:none">搜索</button></div><div id="ncHits"></div>');
 $('#ncQ').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)search()};
 $('#ns').value=draft.song||'';$('#na').value=draft.artist||'';
}
function submit(data){
 if(waiting)return;
 waiting=true;bridge('cloudSend',data)
}
input.oninput=()=>$('#ncSend').disabled=!input.value.trim();
input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('#ncSend').click()};
emoji.innerHTML=Array.from('😀😁😊😆😘😱😭😳😔😂😈🥰😷😋😅😇😎😤🤔🙃😶🥺😴😵').map(e=>'<button data-n="face">'+e+'</button>').join('');
const faces=emoji.innerHTML;$('#ncTitle').onclick=()=>{
 if(!look||!['chat','dm','notes'].includes(page))return;
 const box=document.createElement('div');
 box.style.cssText='position:absolute;inset:0;background:#0007;display:grid;place-items:center;z-index:99;padding:16px';
 box.innerHTML='<div style="width:100%;border-radius:20px;background:white;text-align:center;overflow:hidden;padding-bottom:24px"><img referrerpolicy="no-referrer" src="'+esc(look.bg)+'" style="height:148px;width:100%;object-fit:cover"><img referrerpolicy="no-referrer" src="'+esc(peer.avatar)+'" style="position:relative;margin:-39px auto 10px;width:78px;height:78px;border:3px solid white;border-radius:50%;object-fit:cover"><b>'+esc(peer.name)+'</b>'+(page==='dm'&&look.handle?'<div>@'+esc(look.handle)+'</div>':'')+'<small>点击返回</small></div>';
 box.onclick=()=>box.remove();box.id='ncProfile';root.append(box)
};
root.onclick=e=>{
 const b=e.target.closest('[data-n]');if(!b)return;
 const a=b.dataset.n,r=rows[b.dataset.i];
 if(a==='st')return submit({dm:true,sticker:true,text:stickers[b.dataset.i].label});
 if(a==='search')return search();
 if(a==='pick'){selected=tracks[b.dataset.i];$('#ns').value=selected.song;$('#na').value=selected.artist;$('#ncHits').innerHTML='';$('#ncQ').value='';return}
 if(page==='dm'&&(a==='back'||a==='switch')){root.hidden=true;return}
 if(a==='back'&&['chat','notes'].includes(page)){root.hidden=true;return}
 if(a==='back'||a==='switch')return show(page==='chat'||page==='edit'?'notes':'chat');
 if(a==='notes'||a==='chat')return show(a);
 if(a==='emoji')emoji.hidden=!emoji.hidden;
 if(a==='face'){input.value+=b.textContent;input.oninput()}
 if(a==='send'&&input.value.trim())submit({dm:page==='dm',text:input.value.trim()});
 if(a==='new'||a==='quote'||a==='music'||a==='forward'||a==='convert'){
 draft=a==='convert'?{...selected,song:$('#ns').value,artist:$('#na').value}:r||{};
 show(a==='music'||a==='forward'?'music':'edit')
 }
 if(a==='play')bridge('playMusicInIsland',{title:r.song,artist:r.artist,cover:r.cover,cloudId:r.cloudId});
 if(a==='publish'){
 const note=page==='edit',song=$('#ns').value.trim(),artist=$('#na').value.trim(),title=$('#nt')?.value.trim(),text=$('#nb')?.value.trim();
 if(!song&&(artist||!note||(!title&&!text)))return alert('请填写歌曲名或笔记内容');
 submit({note,song,artist,title,text,cloudId:song===selected.song&&artist===selected.artist?(selected.cloudId||selected.id):''})
 }
};
document.querySelectorAll('section>nav').forEach(n=>{
 const b=document.createElement('button');b.className='ncTab';b.innerHTML='<span style="font-size:21px;line-height:26px;color:#f33">♫</span>网易云';b.onclick=()=>show('chat');n.append(b)
});
const portrait=watchPortrait(document);
receive=(action,p)=>{
 if(action==='cloudResult')return results(p);if(action==='cloudAck'){waiting=false;if(p.error)return alert(p.error);if(page==='chat'||page==='dm'){input.value='';input.oninput()}show(page==='dm'?'dm':page==='edit'?'notes':'chat');return}
 if(action!=='syncFromST')return;
 if(scope!==p.cloudScope){$('#ncProfile')?.remove();drafts={};scope=p.cloudScope;input.value='';input.oninput();page='chat';waiting=false;draft={}}
 portrait(p.sourceAvatar,p.choice,p.ins,p.charProfile.name,p.accounts.wx?.nick,p.accounts.ins?.nick);
 if(basePeer.avatar!==p.charProfile.avatar||look?.dm!==p.look?.dm||look?.insNick!==p.look?.insNick||look?.handle!==p.look?.handle)$('#ncProfile')?.remove();
 stickers=p.stickers||[];me=p.userProfile;look=p.look;basePeer=p.charProfile;peer=basePeer;rows=p.cloudRows||[];
 if(!root.hidden&&['chat','notes','dm'].includes(page))show(page)
};
 undo.push(()=>{dmButton.remove();box.remove();document.querySelectorAll('.ncTab').forEach(n=>n.remove())});
}
function detach(){version++;receive=null;for(const f of undo.splice(0))f();doc=null}
function watch(){
 const d=host.querySelector('#line_phone_iframe')?.contentDocument;
 if(!d||!d.querySelector('#btn-moments-style-settings')||doc===d)return;
 detach();doc=d;mount(doc);processAllMessages()
}
const timer=setInterval(watch,750);
for(const key of ['CHAT_CHANGED','MESSAGE_SENT','MESSAGE_UPDATED','MESSAGE_RECEIVED','MESSAGE_SWIPED','MESSAGE_DELETED','GENERATION_STARTED','GENERATION_ENDED','GENERATION_STOPPED','WORLDINFO_UPDATED']){
 const ev=tavern_events[key];if(ev)eventOn(ev,()=>{
 if(key==='CHAT_CHANGED'){snapshot=null;editor?.remove();editor=null;version++}
 if(key==='GENERATION_STARTED')busy=true;
 if(['CHAT_CHANGED','GENERATION_ENDED','GENERATION_STOPPED'].includes(key))busy=false;
 if(key!=='GENERATION_STARTED')setTimeout(processAllMessages,120)
 })
}
window.addEventListener('pagehide',()=>{disposed=true;clearInterval(timer);detach()},{once:true});
watch()
})();
