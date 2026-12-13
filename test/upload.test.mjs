import {test} from 'node:test';
import assert from 'node:assert/strict';
import {upload} from '../public/js/api.mjs';
test('resumable upload starts after acknowledged bytes and handles already-complete sessions',async()=>{
  const original=globalThis.XMLHttpRequest,calls=[],responses=[{status:308,range:'bytes=0-262143'},{status:200}];
  globalThis.XMLHttpRequest=class{constructor(){this.upload={};this.headers={};}open(method,url){this.method=method;this.url=url;}setRequestHeader(key,value){this.headers[key]=value;}getResponseHeader(){return this.result.range;}send(body){calls.push({body,headers:this.headers});this.result=responses.shift();this.status=this.result.status;queueMicrotask(()=>this.onload());}};
  try{await upload('https://storage.example.test',new Blob([new Uint8Array(400000)]));assert.equal(calls[0].headers['Content-Range'],'bytes */400000');assert.equal(calls[1].headers['Content-Range'],'bytes 262144-399999/400000');assert.equal(calls[1].body.size,137856);
    responses.push({status:200});await upload('https://storage.example.test',new Blob(['already saved']));assert.equal(calls.length,3);
    responses.push({status:404});await assert.rejects(upload('https://storage.example.test',new Blob(['expired'])),error=>error.uploadExpired===true);
  }finally{globalThis.XMLHttpRequest=original;}
});
