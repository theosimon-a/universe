import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { build, dist } from './build.mjs';

const {policy,files}=await build();
const allow=new Set(files.map(e=>e.path));
allow.add('manifest.json');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json; charset=utf-8','.md':'text/plain; charset=utf-8'};
const rawPort=process.env.PORT??'0';
if(!/^\d{1,5}$/.test(rawPort) || Number(rawPort)>65535) throw new Error('Invalid PORT');
const server=createServer(async(req,res)=>{
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405,{'Allow':'GET, HEAD'});return res.end();}
  // No path decoding, traversal or directory listing; only generated paths.
  const path=req.url==='/'?'index.html':req.url?.slice(1);
  if(!path||!allow.has(path)){res.writeHead(404);return res.end('Not found');}
  try{
    const bytes=await readFile(join(dist,path));
    res.writeHead(200,{'Content-Type':mime[extname(path)]??'text/plain; charset=utf-8','Content-Length':bytes.length,'Content-Security-Policy':policy,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cache-Control':'no-store'});
    res.end(req.method==='HEAD'?undefined:bytes);
  }catch{res.writeHead(404);res.end('Not found');}
});
server.listen(Number(rawPort),'127.0.0.1',()=>console.log('Universe: http://127.0.0.1:'+server.address().port+'/'));
