import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setupInstall} from '../public/js/install.mjs';

function fixture({ios=false,installed=false,dismissed=false}={}){
  const events={},nodes=new Map(),saved=new Map(dismissed?[['pg-install-dismissed','yes']]:[]);
  const document={getElementById(id){if(!nodes.has(id))nodes.set(id,{hidden:false,textContent:'',showModal(){this.open=true;}});return nodes.get(id);}};
  const window={localStorage:{getItem:key=>saved.get(key),setItem:(key,value)=>saved.set(key,value)},matchMedia:()=>({matches:installed,addEventListener(){}}),addEventListener:(name,handler)=>events[name]=handler};
  const navigator={userAgent:ios?'iPhone':'Chrome',platform:ios?'iPhone':'Win32',maxTouchPoints:ios?5:0};
  setupInstall({window,document,navigator});return {events,saved,get:id=>nodes.get(id)};
}

test('installation is suggested only when supported and native prompt waits for a guest click',async()=>{
  const f=fixture();assert.equal(f.get('install-nudge').hidden,true);
  let prevented=false,prompted=0;
  f.events.beforeinstallprompt({preventDefault(){prevented=true;},async prompt(){prompted++;},userChoice:Promise.resolve({outcome:'accepted'})});
  assert.ok(prevented);assert.equal(prompted,0);assert.equal(f.get('install-nudge').hidden,false);
  await f.get('install-nudge-action').onclick();assert.equal(prompted,1);assert.equal(f.get('install-nudge').hidden,true);
  f.events.appinstalled();assert.equal(f.get('install').hidden,true);
});

test('iPhone gets home-screen instructions, can dismiss the suggestion, and installed apps show neither',async()=>{
  const f=fixture({ios:true});assert.equal(f.get('install-nudge').hidden,false);
  await f.get('install').onclick();assert.equal(f.get('install-help').open,true);assert.match(f.get('install-instructions').textContent,/Share.*Add to Home Screen/);
  f.get('dismiss-install').onclick();assert.equal(f.saved.get('pg-install-dismissed'),'yes');assert.equal(f.get('install-nudge').hidden,true);
  assert.equal(fixture({ios:true,dismissed:true}).get('install-nudge').hidden,true);
  const installed=fixture({ios:true,installed:true});assert.equal(installed.get('install').hidden,true);assert.equal(installed.get('install-nudge').hidden,true);
});
