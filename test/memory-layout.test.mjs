import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tableLayout,constrain,serializePosition,restorePosition} from '../public/js/memory-layout.mjs';

test('scattered prints fit phone, tablet and desktop tables, including large paginated albums',()=>{
  for(const width of [240,288,345,390,768,1280,1600])for(const count of [0,1,30,60,300]){
    const layout=tableLayout(width,count);
    assert.equal(layout.positions.length,count);
    assert.ok(layout.cardWidth>0&&layout.cardWidth<width);
    for(const position of layout.positions){
      assert.ok(position.x>=0&&position.x+layout.cardWidth<=width);
      assert.ok(position.y>=0&&position.y+layout.cardHeight<=layout.height);
      assert.ok(Math.abs(position.angle)<=9);
    }
    assert.equal(new Set(layout.positions.map(p=>`${p.x},${p.y}`)).size,count,'All photos have their own initial position');
  }
});

test('saved arrangements survive viewport changes and malformed storage safely falls back',()=>{
  const desktop=tableLayout(1280,30),mobile=tableLayout(345,30);
  const saved=serializePosition({...desktop.positions[2],x:desktop.width-desktop.cardWidth-20},desktop);
  const restored=restorePosition(saved,mobile,mobile.positions[2]);
  assert.ok(restored.x>=0&&restored.x+mobile.cardWidth<=mobile.width);
  assert.equal(restored.angle,saved.angle);
  assert.ok(Math.abs(restored.y/mobile.rowHeight-saved.y)<.0001);
  for(const invalid of [null,{},'no',{x:NaN,y:0,angle:0},{x:0,y:Infinity,angle:0}])assert.deepEqual(restorePosition(invalid,mobile,mobile.positions[0]),mobile.positions[0]);
  assert.deepEqual(constrain({x:-1e6,y:1e6,angle:100},mobile),{x:14,y:mobile.height-mobile.cardHeight-14,angle:9});
});

test('new pages retain earlier photo positions; scatter again changes the arrangement',()=>{
  assert.deepEqual(tableLayout(1000,60).positions.slice(0,30),tableLayout(1000,30).positions);
  assert.notDeepEqual(tableLayout(345,30,1).positions,tableLayout(345,30,0).positions);
});

test('stored portrait, landscape and square images retain their complete proportions and fit the table',()=>{
  const photos=[{width:1200,height:1900},{width:1800,height:1200},{width:1000,height:1000},{}];
  for(const width of [288,345,768,1280]){
    const layout=tableLayout(width,photos.length,0,photos);
    photos.forEach((photo,index)=>{
      const ratio=photo.width?photo.height/photo.width:1.26;
      assert.ok(Math.abs(layout.cardHeights[index]/layout.cardWidth-ratio)<1e-10);
      assert.ok(layout.positions[index].y+layout.cardHeights[index]<=layout.height);
    });
  }
});
