import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cropBounds,filterPixels,initialEdits,editHistory,instantFrame,signaturePoint,frameWritingArea,renderPhoto} from '../public/js/editor.mjs';
test('crop geometry respects portrait, square, zoom and pan without leaving image bounds',()=>{
  for(const ratio of ['original','1','0.8','1.5'])for(const zoom of [1,2,3])for(const x of [0,.5,1]){
    const bounds=cropBounds(4000,3000,{...initialEdits(),ratio,zoom,x});assert.ok(bounds.x>=0&&bounds.y>=0);assert.ok(bounds.x+bounds.width<=4000.0001);assert.ok(bounds.y+bounds.height<=3000.0001);if(ratio!=='original')assert.ok(Math.abs(bounds.width/bounds.height-Number(ratio))<.001);
  }
});
test('new shots default to a film look; intensity zero preserves original pixels and grain is reproducible',()=>{
  assert.equal(initialEdits().filter,'film');const source=new Uint8ClampedArray([30,80,160,255,220,190,170,255]);
  const neutral=filterPixels(source.slice(),'film',0,{strength:0,width:2,height:1});assert.deepEqual(neutral,source);
  const a=filterPixels(source.slice(),'film',0,{width:2,height:1}),b=filterPixels(source.slice(),'film',0,{width:2,height:1});assert.deepEqual(a,b);assert.notDeepEqual(a,source);assert.equal(a[3],255);
});
test('tonal tools affect dark and light areas independently, and heavy adjustments stay in bounds',()=>{
  const source=new Uint8ClampedArray([15,15,15,255,230,230,230,255]);
  const shadows=filterPixels(source.slice(),'original',0,{shadows:40}),highlights=filterPixels(source.slice(),'original',0,{highlights:-40});
  assert.ok(shadows[0]-source[0]>shadows[4]-source[4]);assert.ok(source[4]-highlights[4]>source[0]-highlights[0]);
  const extreme=filterPixels(source.slice(),'film',35,{contrast:60,saturation:100,warmth:60,grain:100,vignette:100,width:2,height:1});assert.ok([...extreme].every(value=>value>=0&&value<=255));
});
test('edit history restores crops, filters and adjustments, and branches after undo',()=>{
  const original=initialEdits(),history=editHistory(original),crop={...original,ratio:'1',zoom:2},tone={...crop,contrast:30,grain:20};
  history.commit(crop);history.commit(tone);assert.deepEqual(history.undo(),crop);assert.deepEqual(history.undo(),original);assert.deepEqual(history.redo(),crop);
  history.commit({...crop,filter:'mono'});assert.equal(history.canRedo,false);assert.deepEqual(history.undo(),crop);assert.equal(original.filter,'film');
});
test('filters change saved pixels, monochrome has equal channels, brightness clamps and alpha survives',()=>{
  const pixels=new Uint8ClampedArray([230,120,20,255,0,0,0,100]);filterPixels(pixels,'mono');assert.equal(pixels[0],pixels[1]);assert.equal(pixels[1],pixels[2]);assert.equal(pixels[7],100);
  const warm=filterPixels(new Uint8ClampedArray([250,240,200,255]),'warm',35);assert.equal(warm[0],255);assert.equal(warm[3],255);
  const original=new Uint8ClampedArray([10,20,30,255]);assert.deepEqual(filterPixels(original,'original'),original);
});

test('instant prints double the writing margin; signatures stay in that margin at different sizes',()=>{
  for(const [w,h] of [[900,1200],[1200,900],[1000,1000]]){
    const frame=instantFrame(w,h),area=frameWritingArea(frame.width,frame.height);
    assert.ok(Math.abs(frame.signature.height-w*.23*.76*2)<=1);
    assert.ok(frame.height-h-frame.y>frame.y*3);
    assert.ok(area.y>h+frame.y);assert.ok(area.y+area.height<frame.height);
    assert.deepEqual(signaturePoint(-100,-100,area),{x:0,y:0});
    assert.deepEqual(signaturePoint(frame.width*2,frame.height*2,area),{x:1,y:1});
    assert.ok(Math.abs(signaturePoint(area.x+area.width/2,area.y+area.height/2,area).x-.5)<1e-9);
  }
  const initial=initialEdits(),history=editHistory(initial),signed={...initial,signature:[{color:'#293e36',points:[{x:.1,y:.2},{x:.8,y:.6}]}],signatureText:'Love, Alex'};
  history.commit(signed);signed.signature[0].points.push({x:.9,y:.9});
  assert.deepEqual(history.undo().signature,[]);assert.equal(history.redo().signature[0].points.length,2);
  assert.deepEqual(initial.signature,[]);
});

test('export composites ink and typed signatures onto the frame while keeping the editing base unframed',()=>{
  const previous=globalThis.document,canvases=[];
  globalThis.document={createElement(){const calls=[],canvas={width:0,height:0,calls,getContext(){return context;}};
    const context=new Proxy({getImageData:()=>({data:new Uint8ClampedArray(canvas.width*canvas.height*4)})},{get(target,key){if(key in target)return target[key];return (...args)=>calls.push([key,...args]);},set(target,key,value){calls.push(['set',key,value]);target[key]=value;return true;}});
    canvases.push(canvas);return canvas;}};
  try{
    const image={naturalWidth:100,naturalHeight:80},edits={...initialEdits(),signature:[{color:'#a25942',points:[{x:.1,y:.3},{x:.6,y:.7}]}],signatureText:'Alex',takenAt:'2026-11-21T12:00:00-05:00'};
    const logo={width:400,height:300},print=renderPhoto(image,edits,2560,logo);assert.equal(print.width,112);assert.equal(print.height,146);
    assert.ok(print.calls.some(([key,text])=>key==='fillText'&&text==='Alex'));
    assert.ok(print.calls.some(([key])=>key==='stroke'));assert.ok(print.calls.some(([key])=>key==='clip'));
    const watermark=print.calls.find(([key,source])=>key==='drawImage'&&source===logo);
    assert.ok(watermark,'watermark is baked into the saved print');
    const [, ,x,y,width,height]=watermark,writing=instantFrame(100,80).signature;
    assert.equal(x+width/2,print.width/2);assert.ok(y>writing.y+writing.height);
    assert.ok(x+width<=print.width&&y+height<=print.height);
    const stamp=print.calls.find(([key,text])=>key==='fillText'&&text==='11.21.26 | Wedding');
    assert.ok(stamp);assert.equal(stamp[2],print.width/2);assert.ok(stamp[3]>y+height);
    assert.ok(print.height-stamp[3]>=7,'date footer has extra white space below it');
    assert.ok(print.calls.filter(([key,property])=>key==='set'&&property==='strokeStyle').every(([, ,color])=>color==='#000'));
    const base=renderPhoto(image,{...edits,frame:false},2560);assert.equal(base.width,100);assert.equal(base.height,80);assert.ok(!base.calls.some(([key])=>key==='stroke'));
    const bounded=renderPhoto(image,edits,100);assert.ok(bounded.width<=100&&bounded.height<=100);
  }finally{globalThis.document=previous;}
});
