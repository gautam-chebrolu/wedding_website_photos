import {test} from 'node:test';
import assert from 'node:assert/strict';
import {photoStamp,exifTakenAt,photoTakenAt} from '../public/js/photo-stamp.mjs';

test('event stamps use the actual wedding dates and Eastern time, including the 2 pm boundary',()=>{
  for(const [time,stamp] of [
    ['2026-11-19T15:59:00-05:00','11.19.26'],
    ['2026-11-19T16:00:00-05:00','11.19.26 | Haldi'],
    ['2026-11-20T17:44:00','11.20.26'],
    ['2026-11-20T17:45:00','11.20.26 | Sangeet'],
    ['2026-11-21T03:00:00Z','11.20.26 | Sangeet'],
    ['2026-11-21T03:00:00-05:00','11.21.26'],
    ['2026-11-21T06:00:00-05:00','11.21.26 | Wedding'],
    ['2026-11-21T18:59:00Z','11.21.26 | Wedding'],
    ['2026-11-21T19:00:00Z','11.21.26 | Reception'],
    ['2026-11-21T15:00:00-05:00','11.21.26 | Reception'],
    ['2026-11-22T03:00:00Z','11.21.26 | Reception'],
    ['2026-11-22T12:00:00-05:00','11.22.26'],
    ['2027-11-21T12:00:00-05:00','11.21.27'],
  ])assert.equal(photoStamp(time),stamp,time);
  for(const unknown of [null,undefined,'','not a date','2026-02-30T12:00:00','2026-11-21T25:00:00'])assert.equal(photoStamp(unknown),'');
});

function exifFixture(little=true,offset='-05:00'){
  const bytes=new Uint8Array(128),view=new DataView(bytes.buffer),u16=(at,n)=>view.setUint16(at,n,little),u32=(at,n)=>view.setUint32(at,n,little);
  bytes.set(little?[0x49,0x49]:[0x4d,0x4d]);u16(2,42);u32(4,8);
  u16(8,1);u16(10,0x8769);u16(12,4);u32(14,1);u32(18,32);
  u16(32,offset?2:1);u16(34,0x9003);u16(36,2);u32(38,20);u32(42,64);
  bytes.set(new TextEncoder().encode('2026:11:21 12:34:56\0'),64);
  if(offset){u16(46,0x9011);u16(48,2);u32(50,7);u32(54,96);bytes.set(new TextEncoder().encode(offset+'\0'),96);}
  const jpeg=new Uint8Array(bytes.length+12);jpeg.set([255,216,255,225,0,134,69,120,105,102,0,0]);jpeg.set(bytes,12);return jpeg;
}

test('capture dates are read from both TIFF byte orders, with offsets when present',()=>{
  for(const little of [true,false]){
    assert.equal(exifTakenAt(exifFixture(little).buffer),'2026-11-21T12:34:56-05:00');
    assert.equal(exifTakenAt(exifFixture(little,'').buffer),'2026-11-21T12:34:56');
  }
  assert.equal(exifTakenAt(new Uint8Array([1,2,3]).buffer),null);
  assert.equal(exifTakenAt(exifFixture().slice(0,30).buffer),null);
});

test('live capture timestamps survive processing; unknown library dates are not replaced with upload dates',async()=>{
  assert.equal(await photoTakenAt(new Blob([]),Date.parse('2026-11-21T17:00:00Z')),'2026-11-21T17:00:00.000Z');
  assert.equal(await photoTakenAt(new Blob([exifFixture()])),'2026-11-21T12:34:56-05:00');
  const unknown=new Blob(['no metadata']);unknown.lastModified=Date.now();assert.equal(await photoTakenAt(unknown),null);
});
