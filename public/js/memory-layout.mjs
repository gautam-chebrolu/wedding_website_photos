// Deterministic scatter keeps photos discoverable while leaving space to play.
export function hash(value){let result=2166136261;for(const character of value){result^=character.charCodeAt(0);result=Math.imul(result,16777619);}return result>>>0;}
export const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
export function tableLayout(width,count,seed=0,photos=[]){
  width=Math.max(1,width);
  const mobile=width<620,padding=mobile?16:30;
  const columns=mobile?Math.max(1,Math.min(3,Math.floor((width-padding*2)/125))):Math.max(1,Math.floor((width-padding*2)/218));
  const cell=(width-padding*2)/columns;
  const cardWidth=Math.min(mobile?153:204,Math.max(1,cell-14));
  const cardHeights=Array.from({length:count},(_,index)=>{
    const photo=photos[index];
    return photo&&Number.isFinite(photo.width)&&photo.width>0&&Number.isFinite(photo.height)&&photo.height>0?cardWidth*photo.height/photo.width:cardWidth*1.26;
  });
  const cardHeight=cardHeights.reduce((maximum,height)=>Math.max(maximum,height),cardWidth*1.26),rowHeight=cardHeight+(mobile?16:25);
  const rows=Math.ceil(count/columns),height=Math.max(mobile?390:420,rows*rowHeight+padding*2+25);
  const bounds={width,height,cardWidth,cardHeight,rowHeight,padding};
  const positions=Array.from({length:count},(_,index)=>{
    const random=hash(`${seed}:${index}`),column=index%columns,row=Math.floor(index/columns);
    return constrain({x:padding+column*cell+(cell-cardWidth)/2+((random%100)/100-.5)*30,y:padding+row*rowHeight+((random>>>8)%28),angle:((random>>>16)%140-70)/10},bounds);
  });
  return {...bounds,cardHeights,positions};
}
export function constrain(position,bounds){
  const margin=Math.min(14,Math.max(0,(bounds.width-bounds.cardWidth)/2));
  return {x:clamp(Number(position.x)||0,margin,Math.max(margin,bounds.width-bounds.cardWidth-margin)),y:clamp(Number(position.y)||0,14,Math.max(14,bounds.height-bounds.cardHeight-14)),angle:clamp(Number(position.angle)||0,-9,9)};
}
export function serializePosition(position,bounds){return {x:position.x/Math.max(1,bounds.width-bounds.cardWidth),y:position.y/bounds.rowHeight,angle:position.angle};}
export function restorePosition(saved,bounds,fallback){
  if(!saved||!['x','y','angle'].every(key=>Number.isFinite(saved[key])))return fallback;
  return constrain({x:saved.x*Math.max(1,bounds.width-bounds.cardWidth),y:saved.y*bounds.rowHeight,angle:saved.angle},bounds);
}
