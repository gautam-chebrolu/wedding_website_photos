export async function request(path,{method='GET',body,token,binary=false,networkMessage='No connection. Your selected photos are saved on this device; retry when you’re online.'}={}){
  let response;
  try{response=await fetch('/api/photos'+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store'});}catch{throw new Error(networkMessage);}
  if(!response.ok){let data;try{data=await response.json();}catch{}throw Object.assign(new Error(data?.error||'Could not connect to the photo service. Please retry.'),{status:response.status});}
  if(binary)return response.blob();
  if(!response.headers.get('content-type')?.includes('application/json'))throw new Error('Photo service is not available yet. Please try again later.');
  return response.json();
}
function put(url,blob,headers,onProgress){return new Promise((resolve,reject)=>{
  const xhr=new XMLHttpRequest();xhr.open('PUT',url);xhr.timeout=120000;
  for(const [key,value]of Object.entries(headers))xhr.setRequestHeader(key,value);
  xhr.upload.onprogress=event=>onProgress?.(event.loaded);
  xhr.onload=()=>resolve({status:xhr.status,range:xhr.getResponseHeader('Range')});
  xhr.onerror=()=>reject(new Error('Upload interrupted. Your photo is saved here; tap Retry.'));
  xhr.ontimeout=()=>reject(new Error('Upload timed out. Tap Retry to continue.'));xhr.send(blob);
});}
export async function upload(url,blob,onProgress){
  // Query acknowledged bytes before every attempt; failed connections can follow acceptance.
  let status=await put(url,null,{'Content-Range':'bytes */'+blob.size},()=>{});
  if([200,201].includes(status.status))return;
  if([404,410].includes(status.status))throw Object.assign(new Error('Upload session expired'),{uploadExpired:true});
  if(status.status!==308)throw new Error('Could not resume this photo. Please retry.');
  let offset=status.range?Number(status.range.match(/-(\d+)$/)?.[1])+1:0;
  if(!Number.isFinite(offset)||offset<0||offset>blob.size)throw new Error('Upload progress could not be read. Please retry.');
  while(offset<blob.size){
    const end=Math.min(offset+512*1024,blob.size);
    const response=await put(url,blob.slice(offset,end),{'Content-Type':'image/jpeg','Content-Range':`bytes ${offset}-${end-1}/${blob.size}`},loaded=>onProgress?.((offset+loaded)/blob.size));
    if([200,201].includes(response.status)){onProgress?.(1);return;}
    if(response.status!==308)throw new Error('Upload interrupted. Tap Retry to continue.');
    const next=response.range?Number(response.range.match(/-(\d+)$/)?.[1])+1:end;
    if(!Number.isFinite(next)||next<=offset)throw new Error('Upload did not advance. Please retry.');offset=next;
  }
}
