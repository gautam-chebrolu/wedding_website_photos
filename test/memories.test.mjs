import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

// Exercise the actual screen controller without a connected browser. These
// lightweight elements implement only the DOM boundary used by this page.
class Element {
  constructor(tag='div'){
    this.tag=tag;this.events=new Map();this.children=[];this.attrs={};this.styles={};this.hidden=false;this.disabled=false;this.open=false;this.clientWidth=345;
    this.style={setProperty:(key,value)=>this.styles[key]=value};
    this.classes=new Set();this.classList={add:key=>this.classes.add(key),remove:key=>this.classes.delete(key)};
    this.pointers=new Set();
  }
  addEventListener(name,handler){this.events.set(name,[...(this.events.get(name)||[]),handler]);}
  emit(name,extra={}){const event={target:this,preventDefault(){this.defaultPrevented=true;},...extra};for(const handler of this.events.get(name)||[])handler(event);return event;}
  setAttribute(name,value){this.attrs[name]=value;}
  removeAttribute(name){delete this.attrs[name];}
  append(...children){children.forEach(child=>{child.parent=this;this.children.push(child);});}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(child=>child!==this);}
  closest(tag){return this.tag===tag?this:this.parent?.closest(tag)||null;}
  setPointerCapture(id){this.pointers.add(id);}
  hasPointerCapture(id){return this.pointers.has(id);}
  releasePointerCapture(id){this.pointers.delete(id);}
  focus(){this.wasFocused=true;}
  showModal(){this.open=true;}
  close(){this.open=false;this.emit('close');}
}

test('public screen supports drag, touch double-tap, focus navigation, persistence, pagination and gallery closure',async()=>{
  const nodes=new Map(),stored=new Map(),requests=[];
  const get=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);};
  globalThis.document={getElementById:get,createElement:tag=>new Element(tag)};
  globalThis.localStorage={getItem:key=>stored.get(key)||null,setItem:(key,value)=>stored.set(key,value)};
  globalThis.ResizeObserver=class{observe(){}};
  globalThis.location=new URL('https://photos.example.test/memories.html');
  let closed=false,fail=false;
  const photo=(id,caption)=>({id,caption,width:1200,height:900});
  const first=[photo('first','Everyone dancing'),photo('second','A happy moment')];
  globalThis.fetch=async(url,options)=>{
    requests.push({url,options});
    if(fail)throw new Error('offline');
    const data=closed?{galleryEnabled:false,items:[],next:null}:url.includes('cursor=')?{galleryEnabled:true,items:[photo('third','With love')],next:null}:{galleryEnabled:true,items:first,next:'page-two'};
    return new Response(JSON.stringify(data),{headers:{'content-type':'application/json'}});
  };
  await import('../public/js/memories.mjs');
  const table=get('memory-table'),viewer=get('memory-focus');
  assert.equal(table.children.length,2);assert.equal(get('more-memories').hidden,false);
  assert.ok(requests.every(request=>request.url.startsWith('/api/photos/public/gallery')));
  assert.ok(requests.every(request=>!request.options.headers.Authorization),'No phone token is needed to browse');
  const card=table.children[0],before=card.styles['--x'];
  assert.equal(card.children.length,2,'The stored image and an open control have no additional frame or caption strip');
  assert.equal(card.children[0].tag,'img');assert.equal(card.children[1].tag,'button');
  assert.equal(parseFloat(card.style.height)/parseFloat(card.style.width),900/1200,'The print matches the stored image’s proportions');
  const pointer={pointerId:1,isPrimary:true,button:0,pointerType:'touch',clientX:50,clientY:50};
  card.emit('pointerdown',pointer);card.emit('pointermove',{...pointer,clientX:100,clientY:110});card.emit('pointerup',{...pointer,clientX:100,clientY:110});
  assert.notEqual(card.styles['--x'],before);assert.ok(stored.has('pg-memory-table-v1'));assert.equal(viewer.open,false,'A drag does not open the image');
  for(let i=0;i<2;i++){card.emit('pointerdown',pointer);card.emit('pointerup',pointer);}
  assert.equal(viewer.open,true,'A touch double-tap opens the viewer');
  assert.match(get('focus-image').src,/\/public\/files\/first$/);assert.equal(get('focus-caption').textContent,'Everyone dancing');
  assert.equal(get('previous-memory').disabled,true);
  get('next-memory').onclick();assert.match(get('focus-image').src,/second$/);
  get('close-focus').onclick();assert.equal(viewer.open,false);assert.ok(card.wasFocused);
  const keyboard=card.emit('keydown',{key:'ArrowDown',shiftKey:true});assert.ok(keyboard.defaultPrevented);
  card.emit('keydown',{key:'Enter'});assert.equal(viewer.open,true);get('close-focus').onclick();
  await get('more-memories').onclick();assert.equal(table.children.length,3);assert.equal(get('more-memories').hidden,true);assert.equal(get('end-note').hidden,false);
  const moved=card.styles['--x'];await get('refresh-memories').onclick();assert.equal(table.children[0].styles['--x'],moved,'Refreshing preserves the visitor’s arrangement');
  fail=true;await get('more-memories').onclick();assert.equal(get('table-message').hidden,false);assert.equal(table.children.length,2,'A network failure keeps loaded photos');
  fail=false;closed=true;await get('refresh-memories').onclick();assert.equal(table.children.length,0);assert.equal(get('table-empty').hidden,false);assert.match(get('empty-note').textContent,/isn’t open/);assert.equal(get('scatter-memories').disabled,true);
});

test('Album opens the shared table in the app navigation and switching tabs restores the normal app layout',async()=>{
  const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
  const nodes=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(match=>[match[1],new Element()]));
  const body=new Element(),tabs=['camera','selected','mine','gallery'].map(tab=>{const button=new Element('button');button.dataset={tab};return button;});
  for(const element of [body,...tabs]){
    element.classList.toggle=(name,on)=>on?element.classes.add(name):element.classes.delete(name);
  }
  let cameraStops=0;
  const source=(await readFile(new URL('../public/js/app.mjs',import.meta.url),'utf8')).replace(/^import .*;\r?\n/gm,'').replace(/\bexport async function /g,'async function ');
  vm.runInNewContext(source,{
    document:{body,getElementById:id=>nodes.get(id)||null,querySelectorAll:selector=>selector==='[data-tab]'?tabs:[],addEventListener(){}},
    window:{addEventListener(){}},navigator:{onLine:true},localStorage:{getItem:()=>null},
    createCamera:()=>({stop(){cameraStops++;}}),setupInstall(){},setInterval(){},setTimeout(){},clearTimeout(){},
  });
  const album=tabs.find(tab=>tab.dataset.tab==='gallery');album.onclick();
  assert.equal(nodes.get('memory-album').src,'/memories.html?embedded=1');
  assert.equal(nodes.get('gallery-tab').hidden,false);assert.equal(nodes.get('camera-tab').hidden,true);
  assert.ok(body.classes.has('viewing-album'),'Album hides the app heading and gives the table the available space');
  assert.equal(album.attrs['aria-current'],'page');assert.equal(cameraStops,1);
  tabs.find(tab=>tab.dataset.tab==='camera').onclick();
  assert.equal(nodes.get('camera-tab').hidden,false);assert.equal(nodes.get('gallery-tab').hidden,true);
  assert.equal(body.classes.has('viewing-album'),false);assert.equal(album.attrs['aria-current'],undefined);
});
