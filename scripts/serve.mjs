// Local preview for Windows (and any installed Node.js); no ASP.NET or Vercel CLI needed.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import studio from '../api/studio.mjs';
const publicRoot=fileURLToPath(new URL('../wwwroot/',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'};
const port=Number(process.env.PORT)||5188;
const server=http.createServer(async(req,res)=>{
  try {
    const base=`http://localhost:${port}`, url=new URL(req.url,base);
    if(url.pathname==='/api/studio'){
      const chunks=[];let size=0;
      for await(const chunk of req){size+=chunk.length;if(size>16384){res.writeHead(413).end();return;}chunks.push(chunk);}
      const request=new Request(base+url.pathname+url.search,{method:req.method,headers:req.headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)});
      const response=await studio.fetch(request); res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
    }
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}
    const path=resolve(publicRoot,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
    if(!path.startsWith(resolve(publicRoot)+sep) || !(await stat(path)).isFile()){res.writeHead(404).end();return;}
    res.writeHead(200,{'Content-Type':types[extname(path)]||'application/octet-stream','Cache-Control':'no-cache'});
    res.end(req.method==='HEAD'?undefined:await readFile(path));
  } catch {res.writeHead(404).end('Not found.');}
});
server.listen(port,'127.0.0.1',()=>console.log(`Chromatique is ready at http://localhost:${port}`));
export { server };
