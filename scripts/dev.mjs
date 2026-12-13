// Local preview connects only to the synthetic messaging demo. No live guest data.
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../public/',import.meta.url));
const port=Number(process.env.PORT||4312),apiPort=Number(process.env.PHOTO_DEMO_PORT||4311);
const types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
  if(!['127.0.0.1','localhost','[::1]'].includes(new URL('http://'+req.headers.host).hostname)){res.writeHead(403);return res.end();}
  if(req.url.startsWith('/api/')){
    const headers={...req.headers,host:'127.0.0.1:'+apiPort};delete headers.origin;
    const proxy=http.request({hostname:'127.0.0.1',port:apiPort,path:req.url,method:req.method,headers},response=>{res.writeHead(response.statusCode,response.headers);response.pipe(res);});proxy.on('error',()=>{res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Start the messaging synthetic demo on port '+apiPort+' first.'}));});req.pipe(proxy);return;
  }
  try{const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname)),relative=path.relative(root,file);if(relative.startsWith('..')||path.isAbsolute(relative)||relative.split(/[\\/]/).some(part=>part.startsWith('.'))||!types[path.extname(file)])throw new Error();const bytes=await readFile(file);res.writeHead(200,{'Content-Type':types[path.extname(file)]});res.end(bytes);}catch{res.writeHead(404);res.end('Not found');}
});
server.listen(port,'127.0.0.1',()=>console.log(`Wedding photos: http://127.0.0.1:${port} — synthetic demo only`));
for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>server.close());
