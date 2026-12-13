import {request} from './api.mjs';
import {tableLayout,constrain,serializePosition,restorePosition} from './memory-layout.mjs';

const get=id=>document.getElementById(id);
const table=get('memory-table'),viewer=get('memory-focus');
const storageKey='pg-memory-table-v1';
let saved={};
try{const value=JSON.parse(localStorage.getItem(storageKey)||'{}');if(value&&typeof value==='object'&&!Array.isArray(value))saved=value;}catch{}
let items=[],next=null,layout,seed=0,highest=1,loading=false,focused=-1,drag=null,opener=null,loadVersion=0;
const cards=new Map(),positions=new Map();
const fileUrl=(id,thumbnail=false)=>'/api/photos/public/files/'+encodeURIComponent(id)+(thumbnail?'?thumb=1':'');
const message=text=>{get('table-message').textContent=text;get('table-message').hidden=!text;};
const persist=()=>{try{localStorage.setItem(storageKey,JSON.stringify(saved));}catch{/* Browsing still works when local storage is unavailable. */}};
function savePosition(id){saved[id]=serializePosition(positions.get(id),layout);persist();}
function applyPosition(id){const card=cards.get(id),position=positions.get(id);card.style.setProperty('--x',position.x+'px');card.style.setProperty('--y',position.y+'px');card.style.setProperty('--angle',position.angle+'deg');}
function raise(card){card.style.zIndex=String(++highest);}
function arrange(){
  layout=tableLayout(table.clientWidth,items.length,seed,items);
  table.style.height=layout.height+'px';
  items.forEach((item,index)=>{
    const card=cards.get(item.id);card.style.width=layout.cardWidth+'px';card.style.height=layout.cardHeights[index]+'px';
    positions.set(item.id,restorePosition(saved[item.id],layout,layout.positions[index]));applyPosition(item.id);
  });
}
function makeCard(item){
  const card=document.createElement('article');card.className='memory-print';card.tabIndex=0;
  card.setAttribute('aria-label',item.caption?`Photo: ${item.caption}. Enter to open, arrow keys to move.`:'Wedding memory. Enter to open, arrow keys to move.');
  const image=document.createElement('img');image.alt=item.caption||'A memory from Priya and Gautam’s wedding';image.loading='lazy';image.decoding='async';image.draggable=false;image.src=fileUrl(item.id,true);
  // Older texted photos may not have dimensions in their album record.
  image.addEventListener('load',()=>{if(item.width>0&&item.height>0)return;if(image.naturalWidth>0&&image.naturalHeight>0){item.width=image.naturalWidth;item.height=image.naturalHeight;arrange();}});
  image.addEventListener('error',()=>{image.alt='Photo unavailable. Refresh the album to try again.';});
  const open=document.createElement('button');open.type='button';open.className='open-print';open.setAttribute('aria-label','Open '+(item.caption||'this memory'));
  // Fixed application icon; captions and server content always use textContent.
  open.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/></svg>';
  open.onclick=()=>openMemory(item.id,open);
  card.append(image,open);
  let lastDragTime=-Infinity;
  card.addEventListener('dblclick',event=>{if(event.target.closest('button')||performance.now()-lastDragTime<400)return;event.preventDefault();openMemory(item.id,card);});
  card.addEventListener('keydown',event=>{
    if(event.target!==card)return;
    if(event.key==='Enter'||event.key===' '){event.preventDefault();openMemory(item.id,card);return;}
    const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]},direction=directions[event.key];
    if(!direction)return;event.preventDefault();raise(card);
    const position=positions.get(item.id),step=event.shiftKey?40:12;
    positions.set(item.id,constrain({...position,x:position.x+direction[0]*step,y:position.y+direction[1]*step},layout));applyPosition(item.id);savePosition(item.id);
  });
  let lastTap=null;
  card.addEventListener('pointerdown',event=>{
    if(event.target.closest('button')||event.button!==0||drag||!event.isPrimary)return;
    card.focus({preventScroll:true});raise(card);
    drag={id:item.id,pointerId:event.pointerId,x:event.clientX,y:event.clientY,position:{...positions.get(item.id)},moved:false};
    card.setPointerCapture(event.pointerId);
  });
  card.addEventListener('pointermove',event=>{
    if(drag?.id!==item.id||drag.pointerId!==event.pointerId)return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)<6)return;
    drag.moved=true;lastTap=null;card.classList.add('is-dragging');
    positions.set(item.id,constrain({...drag.position,x:drag.position.x+dx,y:drag.position.y+dy},layout));applyPosition(item.id);
  });
  function endDrag(event,canceled=false){
    if(drag?.id!==item.id||drag.pointerId!==event.pointerId)return;
    const moved=drag.moved;drag=null;card.classList.remove('is-dragging');
    if(card.hasPointerCapture(event.pointerId))card.releasePointerCapture(event.pointerId);
    if(moved){savePosition(item.id);lastDragTime=performance.now();lastTap=null;return;}
    if(canceled){lastTap=null;return;}
    if(event.pointerType!=='mouse'){
      const now=performance.now();
      if(lastTap&&now-lastTap.time<350&&Math.hypot(event.clientX-lastTap.x,event.clientY-lastTap.y)<24){lastTap=null;openMemory(item.id,card);}
      else lastTap={time:now,x:event.clientX,y:event.clientY};
    }
  }
  card.addEventListener('pointerup',event=>endDrag(event));
  card.addEventListener('pointercancel',event=>endDrag(event,true));
  card.addEventListener('lostpointercapture',event=>endDrag(event,true));
  cards.set(item.id,card);return card;
}
function empty(title,note){get('table-empty').hidden=false;get('empty-title').textContent=title;get('empty-note').textContent=note;}
function clearTable(){
  loadVersion++;drag=null;items=[];next=null;highest=1;positions.clear();
  cards.forEach(card=>card.remove());cards.clear();if(viewer.open)viewer.close();
}
async function load({more=false}={}){
  if(loading)return;
  loading=true;message('');
  get('refresh-memories').disabled=true;get('more-memories').disabled=true;get('scatter-memories').disabled=true;
  if(!more){clearTable();empty('A little room for every memory.','Setting out the photos…');get('memory-count').textContent='Setting out the memories…';get('more-memories').hidden=true;get('end-note').hidden=true;}
  const version=loadVersion;
  try{
    // Some pages can contain deleted records. Follow those cursors so an empty
    // page cannot hide later approved memories.
    let cursor=more?next:null,added=0;
    do{
      const data=await request('/public/gallery'+(cursor?'?cursor='+encodeURIComponent(cursor):''),{networkMessage:'We couldn’t reach the album. Check your connection, then tap Refresh or try loading more memories again.'});
      if(version!==loadVersion)return;
      if(!data.galleryEnabled){clearTable();get('memory-count').textContent='The album is resting';empty('The memories are on their way.','The shared album isn’t open right now. Come back a little later.');return;}
      for(const item of data.items){if(cards.has(item.id))continue;items.push(item);table.append(makeCard(item));added++;}
      next=data.next;cursor=next;
    }while(!added&&next);
    arrange();get('table-empty').hidden=items.length>0;
    if(!items.length)empty('The first memories are on their way.','Once the organizers approve a photo, it will find a home here. Come back soon, or add a memory of your own.');
    get('memory-count').textContent=`${items.length} ${items.length===1?'memory':'memories'} on the table${next?' · more to explore':''}`;
    get('more-memories').hidden=!next;get('end-note').hidden=!!next||!items.length;
  }catch(error){
    if(!items.length){empty('Let’s try that again.',error.message);get('memory-count').textContent='Couldn’t open the album';}
    else message(error.message);
  }finally{
    loading=false;get('refresh-memories').disabled=false;get('more-memories').disabled=false;get('scatter-memories').disabled=!items.length;
  }
}
function openMemory(id,source){
  focused=items.findIndex(item=>item.id===id);if(focused<0)return;
  opener=source;if(!viewer.open)viewer.showModal();showFocused();
}
function showFocused(){
  const item=items[focused];if(!item)return;
  const image=get('focus-image'),status=get('focus-loading'),url=fileUrl(item.id);
  status.hidden=false;status.textContent='Bringing this memory into focus…';image.hidden=true;
  image.onload=()=>{image.hidden=false;status.hidden=true;};
  image.onerror=()=>{image.hidden=true;status.hidden=false;status.textContent='This photo is unavailable. Close this view and refresh the album to try again.';};
  image.alt=item.caption||'A memory from Priya and Gautam’s wedding';image.src=url;
  get('focus-caption').textContent=item.caption||'One of the moments we’re keeping.';
  get('focus-counter').textContent=`${focused+1} of ${items.length}${next?' loaded memories':' memories'}`;
  get('previous-memory').disabled=focused===0;get('next-memory').disabled=focused===items.length-1;
}
function step(direction){if(focused+direction<0||focused+direction>=items.length)return;focused+=direction;showFocused();}
get('close-focus').onclick=()=>viewer.close();
get('previous-memory').onclick=()=>step(-1);get('next-memory').onclick=()=>step(1);
viewer.addEventListener('keydown',event=>{if(event.key==='ArrowLeft'){event.preventDefault();step(-1);}if(event.key==='ArrowRight'){event.preventDefault();step(1);}});
viewer.addEventListener('close',()=>{get('focus-image').removeAttribute('src');get('focus-image').onload=null;get('focus-image').onerror=null;opener?.focus({preventScroll:true});});
for(const dialog of [viewer,get('share-dialog')])dialog.addEventListener('click',event=>{if(event.target!==dialog)return;const rect=dialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close();});
get('refresh-memories').onclick=()=>load();get('more-memories').onclick=()=>load({more:true});
get('scatter-memories').onclick=()=>{seed++;items.forEach(item=>delete saved[item.id]);persist();arrange();};
get('share-memories').onclick=async()=>{
  const url=new URL('/memories.html',location.origin).href;
  if(navigator.share){try{await navigator.share({title:'A table full of memories · Priya & Gautam',text:'Our wedding, through everyone’s eyes.',url});return;}catch(error){if(error.name==='AbortError')return;}}
  get('share-url').value=url;get('copy-message').textContent='';get('share-dialog').showModal();
};
get('close-share').onclick=()=>get('share-dialog').close();
get('share-url').onclick=()=>get('share-url').select();
get('copy-link').onclick=async()=>{try{await navigator.clipboard.writeText(get('share-url').value);get('copy-message').textContent='Link copied. Share a little joy.';}catch{get('share-url').select();get('copy-message').textContent='Select and copy the link above to share it.';}};
let resizeTimer,previousWidth=table.clientWidth;
new ResizeObserver(()=>{if(Math.abs(table.clientWidth-previousWidth)<1)return;previousWidth=table.clientWidth;clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(drag){const card=cards.get(drag.id);card?.classList.remove('is-dragging');drag=null;}arrange();},120);}).observe(table);
await load();
