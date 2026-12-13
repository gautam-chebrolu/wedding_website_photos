import {readFile,mkdir,copyFile,readdir,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {deflateSync} from 'node:zlib';
await mkdir(new URL('../public/vendor/',import.meta.url),{recursive:true});
await copyFile(new URL('../node_modules/heic2any/dist/heic2any.min.js',import.meta.url),new URL('../public/vendor/heic2any.min.js',import.meta.url));
await copyFile(new URL('../node_modules/heic2any/LICENSE.md',import.meta.url),new URL('../public/vendor/HEIC-LICENSE.txt',import.meta.url));
const ids=[];
for(const page of ['index.html','memories.html']){
  const html=await readFile(new URL('../public/'+page,import.meta.url),'utf8'),pageIds=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
  if(new Set(pageIds).size!==pageIds.length)throw new Error('Duplicate element IDs in '+page);
  ids.push(...pageIds);
  for(const match of html.matchAll(/(?:src|href)="(\/[^"?#]+)"/g))if(match[1]!=='/')await readFile(new URL('../public'+match[1],import.meta.url));
}
for(const file of await readdir(new URL('../public/js/',import.meta.url))){const url=new URL('../public/js/'+file,import.meta.url),source=await readFile(url,'utf8');for(const match of source.matchAll(/\$\('([\w-]+)'\)/g))if(!ids.includes(match[1]))throw new Error('Missing element: '+match[1]);const result=spawnSync(process.execPath,['--check',url.pathname.replace(/^\/([A-Za-z]:)/,'$1')],{encoding:'utf8'});if(result.status)throw new Error(result.stderr);}
// Generate install icons without introducing an image build dependency.
function crc(bytes){let value=0xffffffff;for(const byte of bytes){value^=byte;for(let i=0;i<8;i++)value=(value>>>1)^((value&1)?0xedb88320:0);}return(value^0xffffffff)>>>0;}
function chunk(type,bytes){const name=Buffer.from(type),size=Buffer.alloc(4),sum=Buffer.alloc(4);size.writeUInt32BE(bytes.length);sum.writeUInt32BE(crc(Buffer.concat([name,bytes])));return Buffer.concat([size,name,bytes,sum]);}
for(const size of [192,512]){const raw=Buffer.alloc((size*4+1)*size);for(let y=0;y<size;y++)for(let x=0;x<size;x++){const px=x/size*192,py=y/size*192,index=y*(size*4+1)+1+x*4;let color=[228,233,221];if(px>30&&px<162&&py>55&&py<143)color=[41,62,54];if(px>35&&px<157&&py>60&&py<138)color=[248,247,241];const d=Math.hypot(px-96,py-101);if(d<31)color=[41,62,54];if(d<26&&d>17)color=[159,86,63];if(px>123&&px<147&&py>68&&py<78)color=[41,62,54];raw.set([...color,255],index);}const header=Buffer.alloc(13);header.writeUInt32BE(size);header.writeUInt32BE(size,4);header[8]=8;header[9]=6;await writeFile(new URL('../public/icon-'+size+'.png',import.meta.url),Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]));}
console.log('Photo app validated; static assets, install icons and on-demand HEIC decoder ready.');
