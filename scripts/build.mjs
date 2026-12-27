import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile, lstat } from 'node:fs/promises';
import { dirname, extname, basename, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const input = join(root, 'src');
export const dist = join(root, 'dist');
const validTypes = new Set(['.js','.css','.svg']);
const sha = value => createHash('sha256').update(value).digest('hex');
const sri = value => 'sha256-' + createHash('sha256').update(value).digest('base64');

async function directory(path) {
  await mkdir(path, { recursive: true });
  if (!(await lstat(path)).isDirectory()) throw new Error('Unsafe output directory');
}
async function output(path, bytes) {
  let previous;
  try { previous = await lstat(path); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  if (previous && (!previous.isFile() || previous.nlink > 1)) throw new Error('Unsafe output file: ' + path);
  await writeFile(path, bytes);
}

export async function build() {
  const assetsDir = join(input,'assets');
  const assets = (await readdir(assetsDir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name,'en'));
  const map = new Map(), entries = [];
  let html = await readFile(join(input,'index.html'),'utf8');
  if (/integrity=|assets\/[^"']+\.[0-9a-f]{16}\./.test(html)) throw new Error('Use stable asset references without SRI in source HTML');
  for (const file of assets) {
    if (!file.isFile() || !/^[a-z0-9-]+\.(?:js|css|svg)$/.test(file.name) || !validTypes.has(extname(file.name))) throw new Error('Unexpected source asset: ' + file.name);
    const ext = extname(file.name);
    const bytes = await readFile(join(assetsDir,file.name));
    const digest = sha(bytes);
    const built = basename(file.name,ext) + '.' + digest.slice(0,16) + ext;
    map.set(file.name, {path:'assets/'+built,bytes,sha256:digest,sri:sri(bytes),ext});
  }
  const used = new Set();
  html = html.replace(/((?:src|href)=")assets\/([^"\s]+)"/g, (_,prefix,name)=>{
    const entry=map.get(name);
    if (!entry) throw new Error('Missing source asset: ' + name);
    used.add(name);
    return prefix+entry.path+'"'+(entry.ext==='.js'||entry.ext==='.css'?' integrity="'+entry.sri+'"':'');
  });
  if (used.size!==map.size) throw new Error('Unreferenced source asset');
  if (/\b(?:src|href)="(?:https?:|\/\/|\/)/i.test(html)) throw new Error('Non-relative embedded asset');
  const inlineStyles = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m=>"'"+sri(m[1])+"'");
  const policy = "default-src 'none'; script-src 'self'; script-src-attr 'none'; style-src 'self' "+inlineStyles.join(' ')+"; style-src-attr 'none'; img-src 'self'; font-src 'none'; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; worker-src 'none'; frame-src 'none'; media-src 'none'; manifest-src 'none'";
  await directory(dist); await directory(join(dist,'assets'));
  const add=async(path,bytes)=>{
    await output(join(dist,path),bytes);
    entries.push({path,bytes:Buffer.byteLength(bytes),sha256:sha(bytes)});
  };
  for (const entry of map.values()) await add(entry.path,entry.bytes);
  await add('index.html',html);
  for (const name of ['LICENSE','BRANDING.md','THIRD_PARTY_NOTICES.md']) await add(name,await readFile(join(root,name)));
  await add('_headers',"/*\n  Content-Security-Policy: "+policy+"\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n");
  entries.sort((a,b)=>a.path.localeCompare(b.path,'en'));
  const manifest = {format:1,files:entries};
  await output(join(dist,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  // Never serve unlisted files; a fresh checkout has no stale build assets.
  const old = (await readdir(join(dist,'assets'))).filter(name=>!entries.some(e=>e.path==='assets/'+name));
  if(old.length) console.warn('Older generated assets remain in dist/assets; use a fresh checkout for a clean distribution.');
  return {policy,files:entries};
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const result=await build();
  console.log('Universe build: '+result.files.length+' files plus manifest.');
}
