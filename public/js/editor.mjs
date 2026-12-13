import {photoStamp} from './photo-stamp.mjs';
export const initialEdits=()=>({rotation:0,ratio:'original',brightness:0,contrast:0,saturation:0,warmth:0,highlights:0,shadows:0,fade:0,grain:0,vignette:0,strength:100,straighten:0,flip:false,zoom:1,x:.5,y:.5,filter:'film',frame:true,signature:[],signatureText:'',takenAt:null});
let weddingLogo,watermarkLoad;
export function loadWatermark(){
  if(weddingLogo)return Promise.resolve();
  return watermarkLoad||=(async()=>{const logo=new Image();logo.src='/wedding_logo.svg';try{await logo.decode();weddingLogo=logo;}catch{watermarkLoad=null;throw new Error('Could not load the wedding logo. Reconnect and try again.');}})();
}
export const FILTERS=['film','original','warm','mono','cool','faded'];
export function editHistory(value){const past=[],future=[];let current=structuredClone(value);return {
  commit(next){if(JSON.stringify(next)===JSON.stringify(current))return;past.push(current);if(past.length>60)past.shift();current=structuredClone(next);future.length=0;},
  undo(){if(past.length){future.push(current);current=past.pop();}return structuredClone(current);},
  redo(){if(future.length){past.push(current);current=future.pop();}return structuredClone(current);},
  get canUndo(){return past.length>0;},get canRedo(){return future.length>0;}
};}
export function cropBounds(width,height,edits){
  const ratio=edits.ratio==='original'?width/height:Number(edits.ratio);
  let w=width,h=w/ratio;if(h>height){h=height;w=h*ratio;}w/=edits.zoom;h/=edits.zoom;
  return {x:(width-w)*edits.x,y:(height-h)*edits.y,width:w,height:h};
}
export function filterPixels(data,filter,brightness=0,options={}){
  const strength=(options.strength??100)/100,contrast=1+(options.contrast||0)/100,saturation=1+(options.saturation||0)/100,warmth=(options.warmth||0)*.35;
  const width=options.width||data.length/4,height=options.height||1;
  for(let i=0;i<data.length;i+=4){const original=[data[i],data[i+1],data[i+2]];let [r,g,b]=original;
    if(filter==='mono'){r=g=b=.299*r+.587*g+.114*b;}
    if(filter==='warm'){r=r*1.06+6;g=g*1.01+2;b=b*.92;}
    if(filter==='film'){const curve=v=>255*(.025+.95*(v/255*(1.12-.12*v/255)));r=curve(r)*1.025+2;g=curve(g)*1.01;b=curve(b)*.94+1;}
    if(filter==='cool'){r=r*.94;g=g*1.015;b=b*1.05+4;}
    if(filter==='faded'){r=r*.82+28;g=g*.82+25;b=b*.86+22;}
    r=original[0]+(r-original[0])*strength;g=original[1]+(g-original[1])*strength;b=original[2]+(b-original[2])*strength;
    const luminance=.299*r+.587*g+.114*b;
    const tonal=(options.shadows||0)*(1-luminance/255)**2*.65+(options.highlights||0)*(luminance/255)**2*.65;
    const fade=(options.fade||0)/100;
    const pixel=i/4,x=(pixel%width)/width-.5,y=Math.floor(pixel/width)/height-.5;
    const vignette=Math.max(0,(x*x+y*y)*2-.12)*((options.vignette||0)/100+(filter==='film'?.12*strength:0));
    let seed=((pixel*1664525+1013904223)>>>0);seed^=seed>>>16;seed=Math.imul(seed,0x45d9f3b);seed^=seed>>>16;
    const grain=((seed>>>0)/4294967295-.5)*((options.grain||0)*.38+(filter==='film'?12*strength:0));
    const values=[r+warmth,g,b-warmth];
    for(let channel=0;channel<3;channel++){
      let value=luminance+(values[channel]-luminance)*saturation;value=(value-128)*contrast+128+brightness*2+tonal;value=value*(1-fade*.35)+fade*28;value=value*(1-vignette)+grain;
      data[i+channel]=Math.min(255,Math.max(0,value));
    }
  }return data;
}
async function nativeImage(blob){const url=URL.createObjectURL(blob);try{const image=new Image();image.src=url;await image.decode();if(image.naturalWidth*image.naturalHeight>40000000)throw new Error('This photo is very large. Choose a smaller version, up to 40 megapixels.');return image;}finally{URL.revokeObjectURL(url);}}
let heicLoad;
async function heicDecoder(){if(!window.heic2any)await(heicLoad||=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='/vendor/heic2any.min.js';script.onload=resolve;script.onerror=()=>{heicLoad=null;reject(new Error('HEIC conversion needs a connection on the first use. Reconnect or choose a JPEG.'));};document.head.append(script);}));return window.heic2any;}
export async function decodePhoto(file){
  if(file.size>30*1024*1024)throw new Error('Choose a photo smaller than 30 MB.');
  try{return await nativeImage(file);}catch(error){
    if(/heic|heif/i.test(file.type+' '+file.name)){const convert=await heicDecoder();let converted=await convert({blob:file,toType:'image/jpeg',quality:.9});if(Array.isArray(converted))converted=converted[0];return nativeImage(converted);}
    throw new Error(error.message.includes('megapixels')?error.message:'This image could not be opened. Try a JPEG, PNG, WebP or HEIC photo.');
  }
}
// Coordinates are normalized to the frame's writing area, so a signature stays
// in place across preview sizes, crops, rotations, re-edits and final export.
export function instantFrame(width,height){
  const border=Math.max(1,Math.round(width*.055)),bottom=Math.max(1,Math.round(width*.60)),writing=width*.46;
  return {width:width+border*2,height:height+border+bottom,x:border,y:border,
    signature:{x:border,y:height+border+writing*.08,width,height:writing*.76}};
}
export function signaturePoint(x,y,area){
  return {x:Math.max(0,Math.min(1,(x-area.x)/area.width)),y:Math.max(0,Math.min(1,(y-area.y)/area.height))};
}
export function frameWritingArea(width,height){
  // Reverse the frame proportions using its displayed width.
  const imageWidth=width/1.11,bottom=imageWidth*.60,writing=imageWidth*.46,border=imageWidth*.055;
  return {x:border,y:height-bottom+writing*.08,width:imageWidth,height:writing*.76};
}
export function renderPhoto(image,edits,max=2560,logo=weddingLogo){
  const rotated=document.createElement('canvas'),angle=((edits.rotation%360)+360)%360,swap=angle===90||angle===270;
  // Scale before processing so previews and large camera files stay bounded in memory.
  const scale=Math.min(1,max*edits.zoom/Math.max(image.naturalWidth,image.naturalHeight));
  const w=Math.round(image.naturalWidth*scale),h=Math.round(image.naturalHeight*scale);
  rotated.width=swap?h:w;rotated.height=swap?w:h;
  const ctx=rotated.getContext('2d');ctx.translate(rotated.width/2,rotated.height/2);ctx.rotate((angle+(edits.straighten||0))*Math.PI/180);if(edits.flip)ctx.scale(-1,1);
  const radians=Math.abs((edits.straighten||0))*Math.PI/180;
  const coverage=Math.cos(radians)+Math.sin(radians)*Math.max(w/h,h/w);ctx.scale(coverage,coverage);ctx.drawImage(image,-w/2,-h/2,w,h);
  const bounds=cropBounds(rotated.width,rotated.height,edits),ratio=Math.min(1,max/Math.max(bounds.width,bounds.height));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bounds.width*ratio));canvas.height=Math.max(1,Math.round(bounds.height*ratio));
  const output=canvas.getContext('2d',{willReadFrequently:true});output.fillStyle='#fff';output.fillRect(0,0,canvas.width,canvas.height);output.drawImage(rotated,bounds.x,bounds.y,bounds.width,bounds.height,0,0,canvas.width,canvas.height);
  const pixels=output.getImageData(0,0,canvas.width,canvas.height);filterPixels(pixels.data,edits.filter,edits.brightness,{...edits,width:canvas.width,height:canvas.height});output.putImageData(pixels,0,0);
  rotated.width=rotated.height=1;
  if(!edits.frame)return canvas;
  const frame=instantFrame(canvas.width,canvas.height),print=document.createElement('canvas');print.width=frame.width;print.height=frame.height;
  const ink=print.getContext('2d');ink.fillStyle='#fffdf8';ink.fillRect(0,0,print.width,print.height);ink.drawImage(canvas,frame.x,frame.y);
  const area=frame.signature;ink.save();ink.beginPath();ink.rect(area.x,area.y,area.width,area.height);ink.clip();ink.lineCap=ink.lineJoin='round';ink.lineWidth=Math.max(2,canvas.width*.0035);
  for(const stroke of edits.signature||[]){if(!stroke.points?.length)continue;ink.strokeStyle='#000';ink.beginPath();stroke.points.forEach((point,i)=>{const x=area.x+point.x*area.width,y=area.y+point.y*area.height;if(i===0)ink.moveTo(x,y);else ink.lineTo(x,y);});if(stroke.points.length===1){const point=stroke.points[0];ink.lineTo(area.x+point.x*area.width+.01,area.y+point.y*area.height);}ink.stroke();}
  if(edits.signatureText){ink.fillStyle='#000';ink.font=`italic ${Math.round(area.height*.16)}px Georgia, serif`;ink.textAlign='center';ink.textBaseline='middle';ink.fillText(edits.signatureText,area.x+area.width/2,area.y+area.height*.65,area.width*.9);}
  ink.restore();
  // A separate footer keeps the centered logo and capture stamp below handwriting.
  if(logo){const logoWidth=canvas.width*.12,logoHeight=logoWidth*.75;ink.save();ink.globalAlpha=.7;ink.drawImage(logo,(print.width-logoWidth)/2,print.height-canvas.width*.19,logoWidth,logoHeight);ink.restore();}
  const stamp=photoStamp(edits.takenAt);
  if(stamp){ink.fillStyle='#545b51';ink.font=`${Math.max(1,Math.round(canvas.width*.021))}px sans-serif`;ink.textAlign='center';ink.textBaseline='middle';ink.fillText(stamp,print.width/2,print.height-canvas.width*.072,canvas.width*.85);}
  canvas.width=canvas.height=1;
  // Keep optimized exports bounded even after adding the white frame.
  const finalScale=Math.min(1,max/Math.max(print.width,print.height));
  if(finalScale===1)return print;
  const result=document.createElement('canvas');result.width=Math.round(print.width*finalScale);result.height=Math.round(print.height*finalScale);result.getContext('2d').drawImage(print,0,0,result.width,result.height);print.width=print.height=1;return result;
}
export function toBlob(canvas,quality=.84){return new Promise((resolve,reject)=>canvas.toBlob(blob=>{
  if(!blob)return reject(new Error('Could not prepare this photo. Please try another.'));
  if(blob.size>4*1024*1024&&quality>.55)return resolve(toBlob(canvas,quality-.1));
  if(blob.size>4*1024*1024)return reject(new Error('This photo is still too large. Try cropping or choosing a smaller version.'));
  resolve(blob);
},'image/jpeg',quality));}
