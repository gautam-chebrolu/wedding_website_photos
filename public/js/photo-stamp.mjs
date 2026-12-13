const weddingTime=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});

// EXIF dates without an offset are wall-clock times at the wedding. Dates with
// an offset (including live captures) are converted to Raleigh/Durham time.
export function photoStamp(takenAt){
  if(!takenAt)return '';
  let year,month,day,hour,minute;
  const local=typeof takenAt==='string'&&takenAt.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/);
  if(local){[,year,month,day,hour,minute]=local;}
  else{const date=new Date(takenAt);if(!Number.isFinite(date.getTime()))return '';({year,month,day,hour,minute}=Object.fromEntries(weddingTime.formatToParts(date).map(part=>[part.type,part.value])));}
  const check=new Date(Date.UTC(+year,+month-1,+day));
  if(check.getUTCFullYear()!==+year||check.getUTCMonth()!==+month-1||check.getUTCDate()!==+day||+hour>23||+minute>59)return '';
  const date=`${month}.${day}.${year.slice(-2)}`,key=`${year}-${month}-${day}`,minutes=+hour*60+(+minute);
  let event='';
  if(key==='2026-11-19'&&minutes>=16*60)event='Haldi';
  if(key==='2026-11-20'&&minutes>=17*60+45)event='Sangeet';
  if(key==='2026-11-21'&&minutes>=6*60)event=minutes<14*60?'Wedding':'Reception';
  return date+(event?' | '+event:'');
}

// Only read capture-specific EXIF tags, never file modification timestamps.
// TIFF payloads are embedded in JPEG APP1, PNG eXIf and many HEIC/WebP files.
export function exifTakenAt(buffer){
  const bytes=new Uint8Array(buffer),view=new DataView(buffer);
  for(let base=0;base+8<bytes.length;base++){
    const little=bytes[base]===0x49&&bytes[base+1]===0x49&&bytes[base+2]===42&&bytes[base+3]===0;
    const big=bytes[base]===0x4d&&bytes[base+1]===0x4d&&bytes[base+2]===0&&bytes[base+3]===42;
    if(!little&&!big)continue;
    try{
      const u16=offset=>view.getUint16(base+offset,little),u32=offset=>view.getUint32(base+offset,little);
      const directory=offset=>{
        if(offset<8||base+offset+2>bytes.length)return new Map();
        const count=u16(offset);if(count>256||base+offset+2+count*12>bytes.length)return new Map();
        return new Map(Array.from({length:count},(_,i)=>{const entry=offset+2+i*12;return [u16(entry),entry];}));
      };
      const main=directory(u32(4)),pointer=main.get(0x8769);
      const tags=pointer&&u16(pointer+2)===4?directory(u32(pointer+8)):main;
      const ascii=tag=>{const entry=tags.get(tag);if(entry===undefined||u16(entry+2)!==2)return '';const size=u32(entry+4),offset=size<=4?entry+8:u32(entry+8);if(!size||size>64||base+offset+size>bytes.length)return '';return new TextDecoder().decode(bytes.subarray(base+offset,base+offset+size)).replace(/\0.*$/,'').trim();};
      const original=ascii(0x9003),digitized=ascii(0x9004),date=original||digitized,offset=ascii(original?0x9011:0x9012);
      const match=date.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}:\d{2}:\d{2})$/);
      if(!match)continue;
      const takenAt=`${match[1]}-${match[2]}-${match[3]}T${match[4]}`+(/^[-+]\d{2}:\d{2}$/.test(offset)?offset:'');
      if(photoStamp(takenAt))return takenAt;
    }catch{/* Malformed or unrelated TIFF data is ignored. */}
  }
  return null;
}

export async function photoTakenAt(file,capturedAt=null){
  if(capturedAt!=null)return new Date(capturedAt).toISOString();
  try{return exifTakenAt(await file.slice(0,2*1024*1024).arrayBuffer());}catch{return null;}
}
