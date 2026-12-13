let connection;
export function db(){return connection||=new Promise((resolve,reject)=>{const request=indexedDB.open('pg-photo-queue',1);request.onupgradeneeded=()=>request.result.createObjectStore('photos',{keyPath:'id'});request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(new Error('Your browser could not save selected photos. Turn off private browsing or free some device storage.'));});}
async function operate(mode,action){const database=await db();return new Promise((resolve,reject)=>{const transaction=database.transaction('photos',mode),request=action(transaction.objectStore('photos'));let result;request.onsuccess=()=>result=request.result;transaction.oncomplete=()=>resolve(result);transaction.onerror=()=>reject(new Error('Could not save your selected photo on this device. Please free some storage and retry.'));});}
export const savePhoto=photo=>operate('readwrite',store=>store.put(photo));
export const removePhoto=id=>operate('readwrite',store=>store.delete(id));
export const queuedPhotos=async phone=>(await operate('readonly',store=>store.getAll())).filter(photo=>photo.phone===phone).sort((a,b)=>a.createdAt-b.createdAt);
