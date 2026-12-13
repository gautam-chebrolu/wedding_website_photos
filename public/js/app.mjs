import {request,upload} from './api.mjs';
import {savePhoto,removePhoto,queuedPhotos} from './queue.mjs';
import {initialEdits,decodePhoto,renderPhoto,toBlob,editHistory,frameWritingArea,signaturePoint,loadWatermark} from './editor.mjs';
import {createCamera} from './camera.mjs';
import {photoTakenAt} from './photo-stamp.mjs';
import {setupInstall} from './install.mjs';
const $=id=>document.getElementById(id),show=(id,on)=>$(id).hidden=!on;
const state={session:null,me:null,queue:[],mine:[],mineNext:null,sending:false,keeping:false,selecting:false,tab:'camera',editor:null,urls:new Map(),lightboxUrl:null};
let noticeTimer;
const notify=(text,error=false)=>{const node=$('app-message');node.textContent=text;node.classList.toggle('error',error);node.hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{node.hidden=true;},error?9000:5000);};
const sessionKey='pg-photo-session';
try{state.session=JSON.parse(localStorage.getItem(sessionKey)||'null');}catch{}
const api=(path,options={})=>request(path,{...options,token:state.session?.token});
const camera=createCamera({video:$('camera-video'),onState:info=>{
  show('camera-video',info.active);show('viewfinder-idle',!info.active);show('camera-flip',info.active);show('camera-torch',info.active&&info.torchSupported);
  $('camera-shutter').disabled=!info.active||availableShots()<=0;$('take-photo').textContent=info.active?'◎ Take a photo':'◎ Open camera';
  $('camera-video').dataset.facing=info.facing||'environment';$('camera-body').classList.toggle('live',info.active);
  setTorchState(false);
  $('live-camera-status').textContent=info.active?'Frame your moment. Tap the shutter to take a photo.':'Opening your camera…';
}});
function stopCamera(){camera.stop();if($('live-camera').open)$('live-camera').close();}
$('live-camera').addEventListener('cancel',event=>{event.preventDefault();stopCamera();});
$('live-camera').addEventListener('close',()=>{if(!$('live-camera').open)camera.stop();});
function setTorchState(on){const button=$('camera-torch'),label=on?'Turn camera light off':'Turn camera light on';button.setAttribute('aria-pressed',String(on));button.setAttribute('aria-label',label);button.title=label;}
function availableShots(){return Math.max(0,(state.me?.remaining||0)-state.queue.filter(photo=>!photo.uploadId).length);}
function node(tag,text,className){const element=document.createElement(tag);if(text!==undefined)element.textContent=text;if(className)element.className=className;return element;}
function button(text,action){const element=node('button',text,'text-button');element.type='button';element.addEventListener('click',()=>Promise.resolve(action()).catch(error=>notify(error.message,true)));return element;}
function revoke(prefix){for(const [key,url]of state.urls)if(key.startsWith(prefix)){URL.revokeObjectURL(url);state.urls.delete(key);}}
async function refreshMe(){const session=state.session,result=await api('/me');if(session!==state.session)return;state.me=result;state.session.cached=result;localStorage.setItem(sessionKey,JSON.stringify(state.session));drawUsage();}
function drawUsage(){
  if(!state.me)return;const {remaining,used,limit,settings,reserved}=state.me;
  $('live-camera-count').textContent=String(availableShots()).padStart(2,'0');$('live-camera-shots').setAttribute('aria-label',`${availableShots()} shots left`);$('remaining').textContent=availableShots();$('camera-shots').textContent=String(availableShots()).padStart(2,'0');$('used-count').textContent=`${used} of ${limit} shared${state.queue.length?' · '+state.queue.length+' selected':''}${reserved?' · '+reserved+' uploading':''}`;
  $('album-title').textContent=settings.title;$('welcome').textContent=state.me.name==='Guest'?'Let’s make some memories.':`Welcome, ${state.me.name}. Let’s make some memories.`;
  $('roll').replaceChildren(...Array.from({length:Math.min(limit,50)},(_,i)=>node('i',undefined,i<(used+reserved)*Math.min(limit,50)/limit?'used':'')));
  $('collection-status').textContent=!settings.open?'Photo collection is currently closed. You can still browse the shared album.':remaining?'A few favorites, from your point of view.':'Your roll is full. Thank you for sharing your perspective!';
  for(const id of ['take-photo','camera-launch','choose-photos','native-camera'])$(id).disabled=!settings.open||!availableShots();
  $('camera-shutter').disabled=!settings.open||!availableShots()||!camera.active;
  $('upload-all').disabled=state.sending||!settings.open;
}
function drawQueue(){
  revoke('queue:');$('queue').replaceChildren();$('selected-count').textContent=state.queue.length;
  for(const photo of state.queue){const card=node('article',undefined,'photo-card'),image=node('img');image.alt='Selected wedding photo';const url=URL.createObjectURL(photo.blob);state.urls.set('queue:'+photo.id,url);image.src=url;
    card.append(image,node('p',photo.caption||'A little memory.'));const status=node('p',photo.error||photo.status||'Ready to share',photo.error?'error':'muted');card.append(status);
    card.dataset.id=photo.id;const bar=node('progress');bar.max=1;bar.value=photo.progress||0;bar.hidden=photo.progress==null;bar.setAttribute('aria-label','Upload progress');card.append(bar);
    const actions=node('div',undefined,'actions');if(!state.sending){if(!photo.committed)actions.append(button('Edit',()=>openEditor(photo)),button('Remove',async()=>{if(photo.uploadId)await api('/uploads/'+photo.uploadId+'/cancel',{method:'POST'});await removePhoto(photo.id);await loadQueue();await refreshMe();}));if(photo.error||photo.committed)actions.append(button('Retry',()=>sendQueue([photo.id])));}card.append(actions);$('queue').append(card);
  }
  show('upload-all',state.queue.length>0);$('queue-note').textContent=state.queue.length?`${state.queue.length} selected. Edits are saved on this device until you share or remove them.`:'Your selected photos will appear here. Add a filter, leave a little note, then share.';drawUsage();
}
async function loadQueue(){const session=state.session;if(!session)return;const photos=await queuedPhotos(session.phone);if(session!==state.session)return;state.queue=photos;drawQueue();}
async function activate(){
  show('join-screen',false);show('camera-screen',true);document.body.classList.add('in-app');setTab('camera');
  try{await refreshMe();}catch(error){if(error.status===401||!state.session.cached)throw error;state.me=state.session.cached;drawUsage();notify('Offline: your selected photos stay on this device. Reconnect before sharing.');}
  await loadQueue();if(navigator.onLine)await loadMine();
}
$('join-form').addEventListener('submit',async event=>{event.preventDefault();$('join-button').disabled=true;show('join-error',false);try{
  const result=await request('/join',{method:'POST',body:{phone:$('phone').value,name:$('guest-name').value}});state.session={token:result.token,phone:result.phone};localStorage.setItem(sessionKey,JSON.stringify(state.session));state.me=result;await activate();
}catch(error){$('join-error').textContent=error.message;show('join-error',true);}finally{$('join-button').disabled=false;}});
$('switch-number').onclick=()=>{if(state.sending||state.selecting||state.keeping)return;stopCamera();state.session=null;state.me=null;localStorage.removeItem(sessionKey);revoke('');state.mine=[];$('mine').replaceChildren();$('memory-album').removeAttribute('src');$('queue').replaceChildren();show('camera-screen',false);show('join-screen',true);document.body.classList.remove('in-app','viewing-album');$('phone').focus();};
async function openCamera(){
  if($('take-photo').disabled||state.selecting||state.sending||state.keeping||$('live-camera').open)return;
  if(camera.active)return takeShot();
  if(!navigator.mediaDevices?.getUserMedia){$('camera-status').textContent='Your browser uses the phone camera. You can edit the photo afterwards.';$('camera-file').click();return;}
  $('take-photo').disabled=true;$('camera-launch').disabled=true;$('live-camera').showModal();$('live-camera-status').textContent='Opening your camera…';$('camera-stop').focus();$('camera-status').textContent='Opening your camera…';
  try{await camera.start();$('camera-status').textContent='Frame your moment and press the round shutter. The film look is applied after capture.';}
  catch{stopCamera();$('camera-status').textContent='Camera access is unavailable. Allow camera access in browser settings, or use “Use phone camera instead”.';}
  finally{drawUsage();}
}
$('take-photo').onclick=openCamera;$('camera-launch').onclick=openCamera;
let shooting=false;
async function takeShot(){if(shooting||state.selecting||!availableShots())return;shooting=true;$('camera-shutter').disabled=true;try{const capturedAt=Date.now(),blob=await camera.capture();stopCamera();await selectFiles([blob],true,capturedAt);}catch(error){notify(error.message,true);}finally{shooting=false;drawUsage();}}
$('camera-shutter').onclick=takeShot;
$('camera-stop').onclick=()=>{stopCamera();$('camera-status').textContent='Camera closed. Your photos stay here until you share them.';};
$('camera-flip').onclick=async()=>{try{await camera.flip();}catch{stopCamera();notify('Could not switch cameras. Try the phone camera instead.',true);}};
$('camera-torch').onclick=async()=>{try{setTorchState(await camera.toggleTorch());}catch{notify('The camera light is not available on this device.',true);}};
$('native-camera').onclick=()=>{stopCamera();$('camera-file').click();};$('choose-photos').onclick=()=>{stopCamera();$('library-files').click();};
async function selectFiles(files,openAfter=false,capturedAt=null){
  if(state.selecting||state.sending)return;state.selecting=true;const session=state.session;let prepared=0;
  try{
  await loadWatermark();
  const available=availableShots();if(files.length>available)notify(`You can select ${available} more photo(s) with your current allowance.`);
  let selectedPhoto;
  for(const file of Array.from(files).slice(0,available)){
    try{notify('Developing your photo…');const image=await decodePhoto(file),edits={...initialEdits(),takenAt:await photoTakenAt(file,capturedAt)},editBase=await toBlob(renderPhoto(image,{...edits,filter:'original',frame:false})),baseImage=await decodePhoto(editBase),blob=await toBlob(renderPhoto(baseImage,edits));if(session!==state.session)return;const photo={id:crypto.randomUUID(),phone:state.session.phone,blob,editBase,edits,source:capturedAt!=null?'camera':'library',filter:'film',caption:'',createdAt:Date.now(),status:'Film look · ready to share'};await savePhoto(photo);selectedPhoto=photo;prepared++;await loadQueue();}catch(error){notify(error.message,true);}
  }
  if(prepared&&capturedAt==null)setTab('selected');
  if(prepared)notify(capturedAt!=null?'Sign your photo, add a note, then keep it to send for approval.':`${prepared} photo(s) ready. Edit any favorites, then share.`);
  if(openAfter&&selectedPhoto){state.selecting=false;await openEditor(selectedPhoto);}
  }catch(error){notify(error.message,true);}finally{state.selecting=false;}
}
for(const id of ['camera-file','library-files'])$(id).addEventListener('change',async event=>{await selectFiles(event.target.files,id==='camera-file'||event.target.files.length===1);event.target.value='';});
async function openEditor(photo){
  if(photo.committed||state.keeping)return;
  show('editor-save-note',photo.source==='camera');
  stopCamera();await loadWatermark();const image=await decodePhoto(photo.editBase||photo.blob),edits={...initialEdits(),...photo.edits};state.editor={photo,image,edits,history:editHistory(edits),compare:false};$('caption').value=photo.caption;setEditorControls();$('signature-text').value=edits.signatureText||'';show('editor-error',false);$('editor').showModal();
  for(const button of document.querySelectorAll('[data-filter]')){const canvas=renderPhoto(image,{...initialEdits(),frame:false,filter:button.dataset.filter},120),thumb=node('img');thumb.alt='';thumb.src=canvas.toDataURL('image/jpeg',.75);button.querySelector('img')?.remove();button.prepend(thumb);}
  setEditorTab('sign');
}
const editFields=[['crop','ratio'],['brightness','brightness'],['contrast','contrast'],['saturation','saturation'],['warmth','warmth'],['highlights','highlights'],['shadows','shadows'],['fade','fade'],['grain','grain'],['vignette','vignette'],['strength','strength'],['straighten','straighten'],['zoom','zoom'],['pan-x','x'],['pan-y','y']];
function setEditorControls(){const edits=state.editor.edits;$('signature-text').value=edits.signatureText||'';for(const [id,key]of editFields){$(id).value=edits[key];const output=document.getElementById(id+'-value');if(output)output.textContent=edits[key];}document.querySelectorAll('[data-filter]').forEach(button=>{button.classList.toggle('active',button.dataset.filter===edits.filter);button.setAttribute('aria-pressed',String(button.dataset.filter===edits.filter));});$('undo-edit').disabled=!state.editor.history.canUndo;$('redo-edit').disabled=!state.editor.history.canRedo;}
function renderEditor(){if(!state.editor)return;
  const before=state.editor.compare,compare=$('compare-edit');compare.setAttribute('aria-pressed',String(before));compare.setAttribute('aria-label',before?'Showing before. Show after photo':'Showing after. Show before photo');compare.querySelectorAll('[data-compare]').forEach(label=>label.classList.toggle('active',label.dataset.compare===(before?'before':'after')));
  const edits=state.editor.compare?{...initialEdits(),...Object.fromEntries(['rotation','straighten','flip','ratio','zoom','x','y','frame','signature','signatureText','takenAt'].map(key=>[key,state.editor.edits[key]])),filter:'original'}:state.editor.edits;const canvas=renderPhoto(state.editor.image,edits,1000),target=$('edit-canvas');target.width=canvas.width;target.height=canvas.height;target.getContext('2d').drawImage(canvas,0,0);if(state.editor.tab==='sign'&&!state.editor.edits.signature.length&&!state.editor.edits.signatureText){const area=frameWritingArea(target.width,target.height),ink=target.getContext('2d');ink.fillStyle='#8b9784';ink.font=`italic ${Math.round(area.height*.13)}px Georgia, serif`;ink.textAlign='center';ink.textBaseline='middle';ink.fillText('sign your little memory here',area.x+area.width/2,area.y+area.height/2,area.width*.85);}$('editor-look-note').textContent=state.editor.compare?'Before · the unfiltered photo':state.editor.edits.filter==='film'?'Disposable 400 · warm tones, gentle grain, soft edges.':'Your look · edits are applied to the saved photo.';}
function commitEdit(){state.editor.history.commit(state.editor.edits);state.editor.compare=false;$('compare-edit').setAttribute('aria-pressed','false');setEditorControls();renderEditor();}
function setEditorTab(tab){if(state.editor)state.editor.tab=tab;$('editor-stage').classList.toggle('signing',tab==='sign');document.querySelectorAll('[data-editor-panel]').forEach(panel=>panel.hidden=panel.dataset.editorPanel!==tab);document.querySelectorAll('[data-editor-tab]').forEach(button=>{button.classList.toggle('active',button.dataset.editorTab===tab);button.setAttribute('aria-pressed',String(button.dataset.editorTab===tab));});renderEditor();}
document.querySelectorAll('[data-editor-tab]').forEach(button=>button.onclick=()=>setEditorTab(button.dataset.editorTab));
let renderTimer;
for(const [id,key]of editFields){$(id).oninput=event=>{state.editor.edits[key]=id==='crop'?event.target.value:Number(event.target.value);state.editor.compare=false;const output=document.getElementById(id+'-value');if(output)output.textContent=event.target.value;clearTimeout(renderTimer);renderTimer=setTimeout(renderEditor,70);};$(id).onchange=commitEdit;}
$('rotate').onclick=()=>{state.editor.edits.rotation=(state.editor.edits.rotation+90)%360;commitEdit();};
$('flip-edit').onclick=()=>{state.editor.edits.flip=!state.editor.edits.flip;commitEdit();};
$('filters').onclick=event=>{const filter=event.target.closest('[data-filter]');if(filter){state.editor.edits.filter=filter.dataset.filter;commitEdit();}};
$('reset-edit').onclick=()=>{state.editor.edits={...initialEdits(),signature:state.editor.edits.signature,signatureText:state.editor.edits.signatureText,takenAt:state.editor.edits.takenAt};commitEdit();};
$('undo-edit').onclick=()=>{state.editor.edits=state.editor.history.undo();state.editor.compare=false;setEditorControls();renderEditor();};$('redo-edit').onclick=()=>{state.editor.edits=state.editor.history.redo();state.editor.compare=false;setEditorControls();renderEditor();};
$('compare-edit').onclick=()=>{state.editor.compare=!state.editor.compare;$('compare-edit').setAttribute('aria-pressed',String(state.editor.compare));renderEditor();};
let drag,stroke;
function inkPosition(event){const canvas=$('edit-canvas'),rect=canvas.getBoundingClientRect();return {x:(event.clientX-rect.left)*canvas.width/rect.width,y:(event.clientY-rect.top)*canvas.height/rect.height};}
$('edit-canvas').onpointerdown=event=>{
  if(!state.editor||state.editor.compare||event.isPrimary===false||drag||stroke||(event.pointerType==='mouse'&&event.button!==0))return;
  if(state.editor.tab==='sign'){
    const point=inkPosition(event),area=frameWritingArea(event.target.width,event.target.height);
    if(point.x<area.x||point.x>area.x+area.width||point.y<area.y||point.y>area.y+area.height)return;
    if(state.editor.edits.signature.length>=80)return;
    stroke={color:'#000',points:[signaturePoint(point.x,point.y,area)]};state.editor.edits.signature.push(stroke);event.target.setPointerCapture(event.pointerId);renderEditor();
  }else if(state.editor.tab==='crop'){drag={x:event.clientX,y:event.clientY,panX:state.editor.edits.x,panY:state.editor.edits.y};event.target.setPointerCapture(event.pointerId);}
};
$('edit-canvas').onpointermove=event=>{
  if(event.isPrimary===false)return;
  if(stroke){const point=inkPosition(event),area=frameWritingArea(event.target.width,event.target.height);if(stroke.points.length<1500)stroke.points.push(signaturePoint(point.x,point.y,area));drawSignaturePreview();return;}
  if(!drag)return;const rect=event.target.getBoundingClientRect();state.editor.edits.x=Math.max(0,Math.min(1,drag.panX-(event.clientX-drag.x)/rect.width));state.editor.edits.y=Math.max(0,Math.min(1,drag.panY-(event.clientY-drag.y)/rect.height));setEditorControls();renderEditor();
};
// Add the newest segment directly to the canvas; do not reprocess photo pixels
// while the guest is writing. Full rendering happens once when the stroke ends.
function drawSignaturePreview(){const canvas=$('edit-canvas'),area=frameWritingArea(canvas.width,canvas.height),ctx=canvas.getContext('2d'),points=stroke.points;if(points.length<2)return;const a=points.at(-2),b=points.at(-1);ctx.save();ctx.beginPath();ctx.rect(area.x,area.y,area.width,area.height);ctx.clip();ctx.lineWidth=Math.max(2,area.width*.0035);ctx.lineCap='round';ctx.strokeStyle='#000';ctx.beginPath();ctx.moveTo(area.x+a.x*area.width,area.y+a.y*area.height);ctx.lineTo(area.x+b.x*area.width,area.y+b.y*area.height);ctx.stroke();ctx.restore();}
for(const event of ['pointerup','pointercancel','lostpointercapture'])$('edit-canvas').addEventListener(event,e=>{if(e.isPrimary===false)return;if(drag||stroke){drag=null;stroke=null;commitEdit();}});
$('clear-signature').onclick=()=>{state.editor.edits.signature=[];state.editor.edits.signatureText='';commitEdit();};
$('signature-text').oninput=event=>{state.editor.compare=false;state.editor.edits.signatureText=event.target.value;renderEditor();};$('signature-text').onchange=commitEdit;
$('save-edit').onclick=async()=>{const editor=state.editor;if(!editor||editor.saving||state.sending)return;editor.saving=true;state.keeping=true;$('save-edit').disabled=true;$('editor').querySelector('.dialog-top .icon-button').disabled=true;try{
  if(editor.photo.uploadId)await api('/uploads/'+editor.photo.uploadId+'/cancel',{method:'POST'});
  const blob=await toBlob(renderPhoto(editor.image,editor.edits));
  const id=crypto.randomUUID(),committed=editor.photo.source==='camera';
  await savePhoto({...editor.photo,id,uploadId:null,committed,blob,editBase:editor.photo.editBase||editor.photo.blob,caption:$('caption').value.trim(),filter:editor.edits.filter,edits:editor.edits,error:null,status:committed?'Waiting to send for approval':'Ready to share'});
  await removePhoto(editor.photo.id);
  $('editor').close();await loadQueue();
  if(committed){
    await sendQueue([id]);
    const pending=state.queue.find(photo=>photo.id===id);
    if(pending){pending.error||=navigator.onLine?'Your kept shot is saved. Tap Retry to send it for approval.':'Your kept shot is saved on this device. Reconnect and tap Retry to send it for approval.';await savePhoto(pending);await loadQueue();setTab('selected');notify(pending.error,true);}
    else{setTab('camera');notify('Shot sent for approval! You can see it in My photos.');}
  }else await refreshMe();
}catch(error){if($('editor').open){$('editor-error').textContent=error.message;show('editor-error',true);}else{setTab('selected');notify(error.message,true);}}finally{editor.saving=false;state.keeping=false;$('save-edit').disabled=false;$('editor').querySelector('.dialog-top .icon-button').disabled=false;}};
$('editor').addEventListener('cancel',event=>{if(state.editor?.saving)event.preventDefault();});
$('editor').addEventListener('close',()=>{drag=null;stroke=null;clearTimeout(renderTimer);state.editor=null;$('edit-canvas').width=1;$('edit-canvas').height=1;});
export async function sendQueue(ids){
  if(state.sending||state.selecting)return;if(!navigator.onLine)return notify('Reconnect to share your selected photos.',true);
  state.sending=true;drawQueue();
  try{for(const photo of state.queue.filter(p=>!ids||ids.includes(p.id))){
    try{
      photo.error=null;photo.status='Uploading…';drawQueue();
      let reservation=await api('/uploads',{method:'POST',body:{requestId:photo.id,bytes:photo.blob.size,caption:photo.caption,filter:photo.filter||'original'}});
      photo.uploadId=reservation.id;await savePhoto({...photo,progress:null});
      if(!reservation.complete){
        const progress=value=>{photo.progress=value;const bar=$('queue').querySelector(`[data-id="${photo.id}"] progress`);if(bar){bar.hidden=false;bar.value=value;}};
        try{await upload(reservation.uploadUrl,photo.blob,progress);}
        catch(error){if(!error.uploadExpired)throw error;reservation=await api('/uploads',{method:'POST',body:{requestId:photo.id,bytes:photo.blob.size,caption:photo.caption,filter:photo.filter||'original',restart:true}});await upload(reservation.uploadUrl,photo.blob,progress);}
        photo.status='Finishing…';drawQueue();await api('/uploads/'+reservation.id+'/complete',{method:'POST'});
      }
      await removePhoto(photo.id);photo.status='Shared';notify('Photo shared! It will join the album after organizer review.');
    }catch(error){photo.error=error.message;photo.progress=null;photo.status='Retry when you’re ready';await savePhoto(photo);notify(error.message,true);if(!navigator.onLine)break;}
  }}finally{state.sending=false;await loadQueue();try{await refreshMe();await loadMine();}catch(error){notify(error.message,true);}}
}
$('upload-all').onclick=()=>sendQueue().catch(error=>notify(error.message,true));
async function loadMine(more=false){
  const session=state.session,cursor=state.mineNext;const data=await api('/mine'+(more&&cursor?'?cursor='+encodeURIComponent(cursor):''));if(session!==state.session)return;
  if(!more){revoke('mine:');state.mine=[];}state.mine.push(...data.items);state.mineNext=data.next;
  const target=$('mine');target.replaceChildren();
  for(const photo of state.mine){const card=node('article',undefined,'photo-card'),image=node('img');image.alt=photo.caption||'A wedding memory';image.loading='lazy';card.append(image,node('p',photo.caption||(photo.moderation==='approved'?'In the shared album':photo.moderation==='rejected'?'Not selected for the shared album':'Waiting for organizer review')));image.onclick=()=>openPhoto(photo).catch(error=>notify(error.message,true));target.append(card);
    const key='mine:'+photo.id;if(state.urls.has(key))image.src=state.urls.get(key);else api('/files/'+photo.id+'?thumb=1',{binary:true}).then(blob=>{if(!state.session||!image.isConnected)return;const url=URL.createObjectURL(blob);state.urls.set(key,url);image.src=url;}).catch(()=>{image.alt='Photo unavailable. Refresh to try again.';});
  }
  show('more-mine',!!data.next);
}
for(const [prefix,more]of [['refresh',false],['more',true]])$(prefix+'-mine').onclick=()=>loadMine(more).catch(error=>notify(error.message,true));
async function openPhoto(photo){const session=state.session,blob=await api('/files/'+photo.id,{binary:true});if(session!==state.session)return;if(state.lightboxUrl)URL.revokeObjectURL(state.lightboxUrl);state.lightboxUrl=URL.createObjectURL(blob);$('lightbox-image').src=state.lightboxUrl;$('lightbox-caption').textContent=photo.caption||'Through your eyes';$('download-photo').onclick=()=>{const link=node('a');link.href=state.lightboxUrl;link.download=photo.id+'.jpg';link.click();};$('lightbox').showModal();}
$('lightbox').addEventListener('close',()=>{if(state.lightboxUrl)URL.revokeObjectURL(state.lightboxUrl);state.lightboxUrl=null;$('lightbox-image').removeAttribute('src');});
function setTab(tab){
  state.tab=tab;if(tab!=='camera')stopCamera();
  document.body.classList.toggle('viewing-album',tab==='gallery');
  for(const name of ['camera','selected','mine','gallery'])show(name+'-tab',name===tab);
  if(tab==='gallery')$('memory-album').src='/memories.html?embedded=1';
  document.querySelectorAll('[data-tab]').forEach(button=>{const active=button.dataset.tab===tab;button.classList.toggle('active',active);if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');});
}
document.querySelectorAll('[data-tab]').forEach(button=>button.onclick=()=>setTab(button.dataset.tab));
const prompts=['The people who make your table your table.','A happy tear. A huge grin. A very good hug.','The tiniest detail you hope we remember.','Your best dance-floor perspective.','A beautiful moment between the big moments.'];let prompt=0;
$('next-prompt').onclick=()=>$('photo-prompt').textContent=prompts[++prompt%prompts.length];
function connectivity(){$('connection').textContent=navigator.onLine?'ONLINE':'SAVED ON DEVICE';if(navigator.onLine&&state.session)refreshMe().catch(()=>{});}
window.addEventListener('online',()=>{connectivity();notify('You’re back online. Tap Share or Retry to continue your uploads.');});window.addEventListener('offline',connectivity);connectivity();
setupInstall({window,document,navigator});
if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
// Texted photos spend the same allowance even while the guest leaves this page open.
setInterval(()=>{if(state.session&&!document.hidden&&navigator.onLine&&!state.sending)refreshMe().catch(()=>{});},20000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopCamera();if(!document.hidden&&state.session&&navigator.onLine)refreshMe().catch(()=>{});});
window.addEventListener('pagehide',()=>stopCamera());
if(state.session)activate().catch(error=>{if(error.status===401){state.session=null;localStorage.removeItem(sessionKey);show('camera-screen',false);show('join-screen',true);document.body.classList.remove('in-app');}else notify(error.message,true);});
