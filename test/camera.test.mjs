import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCamera,portraitBounds} from '../public/js/camera.mjs';
function fixture(getMedia){let stops=0,ended,applied;const track={stop(){stops++;},getCapabilities:()=>({torch:true}),applyConstraints:async value=>applied=value,addEventListener:(name,callback)=>ended=callback};const stream={getTracks:()=>[track],getVideoTracks:()=>[track]},video={srcObject:null,play:async()=>{},videoWidth:1200,videoHeight:900},states=[],constraints=[];const camera=createCamera({video,onState:state=>states.push(state),getMedia:getMedia|| (async value=>{constraints.push(value);return stream;})});return {camera,stream,video,states,constraints,stops:()=>stops,end:()=>ended(),applied:()=>applied};}
test('custom camera requests video only, rear camera by default, and releases tracks on close',async()=>{
  const f=fixture();await f.camera.start();assert.equal(f.constraints[0].audio,false);assert.equal(f.constraints[0].video.facingMode.ideal,'environment');assert.equal(f.camera.active,true);assert.equal(f.video.srcObject,f.stream);await f.camera.toggleTorch();assert.equal(f.applied().advanced[0].torch,true);f.camera.stop();assert.equal(f.stops(),1);assert.equal(f.camera.active,false);assert.equal(f.video.srcObject,null);
});
test('camera switching stops the previous track and an ended camera updates its controls',async()=>{
  const f=fixture();await f.camera.start();await f.camera.flip();assert.equal(f.constraints[1].video.facingMode.ideal,'user');assert.equal(f.stops(),1);f.end();assert.equal(f.camera.active,false);assert.equal(f.states.at(-1).active,false);
});
test('closing while permission is pending releases a late stream instead of reopening the camera',async()=>{
  let resolve;const f=fixture(()=>new Promise(done=>resolve=done)),opening=f.camera.start();f.camera.stop();resolve(f.stream);assert.equal(await opening,false);assert.equal(f.stops(),1);assert.equal(f.camera.active,false);
});

test('camera stays portrait even when the device turns landscape',async()=>{
  const previous=globalThis.matchMedia;
  try{
    for(const portrait of [true,false]){
      globalThis.matchMedia=()=>({matches:portrait});
      const f=fixture();await f.camera.start();const {video}=f.constraints[0];
      assert.equal(video.aspectRatio.ideal,4/5);
      assert.ok(video.width.ideal<video.height.ideal);f.camera.stop();
    }
  }finally{if(previous===undefined)delete globalThis.matchMedia;else globalThis.matchMedia=previous;}
});

test('capture uses the same centered portrait crop as the viewfinder',async()=>{
  const previous=globalThis.document,draws=[],blob=new Blob(['portrait']);let canvas;
  globalThis.document={createElement(){canvas={width:0,height:0,getContext:()=>({drawImage:(...args)=>draws.push(args)}),toBlob:done=>done(blob)};return canvas;}};
  try{
    const f=fixture();await f.camera.start();assert.equal(await f.camera.capture(),blob);
    assert.equal(canvas.width/canvas.height,4/5);
    assert.deepEqual(draws[0],[f.video,240,0,720,900,0,0,720,900]);f.camera.stop();
    for(const [w,h] of [[900,1200],[1920,1080],[600,1600]]){const bounds=portraitBounds(w,h);assert.equal(bounds.width/bounds.height,4/5);assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=w&&bounds.y+bounds.height<=h);}
  }finally{globalThis.document=previous;}
});
