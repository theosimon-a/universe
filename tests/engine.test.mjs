import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { build } from '../scripts/build.mjs';

const load = file => vm.runInThisContext(readFileSync(new URL('../src/assets/'+file,import.meta.url),'utf8'),{filename:file});
load('pintura.js'); load('campo.js');
const strokes=[-15000,-5000,5000,15000].map(x=>[0,205,100,0,0,10000,Array.from({length:30},()=>[x,0,0,1000]).flat()]);
const hash=x=>createHash('sha256').update(Buffer.from(x.buffer,x.byteOffset,x.byteLength)).digest('hex');
const digest=g=>[hash(g.voxels),hash(g.instances.subarray(0,g.count*UniversePaint.STRIDE))];

test('bounded density nuclei and deterministic replay',()=>{
  const field=new UniversePaint.Field(strokes), snapshot=field.snapshot();
  const before=digest(field);
  assert.equal(field.report().cores.length,3);
  assert.equal(field.report().packets,120);
  assert.equal(field.report().tidal,30);
  assert(field.undo());
  assert.equal(field.report().packets,90);
  assert(field.redo());
  assert.deepEqual(digest(field),before);
  assert.deepEqual(digest(new UniversePaint.Field(snapshot)),before);
  // Digest equality is local, not an exact cross-platform float-byte promise.
  console.log('Voxel and used-instance SHA-256:', before.join(' '));
});

test('forward/inverse visual field correspondence',()=>{
  const field=new UniversePaint.Field(strokes);
  field.flow.advance(0,100,true);
  let max=0;
  for(let i=0;i<101;i++){
    const p=[-.5+(i-50)*.019,.15,.05];
    const q=field.flow.map(field.flow.map(p),true);
    max=Math.max(max,Math.hypot(...q.map((v,j)=>v-p[j])));
  }
  assert(max<.0002);
  console.log('Maximum sampled visual-unit roundtrip error:',max);
});

test('build reproducibility, assets and integrity',async()=>{
  const a=await build(),b=await build();
  assert.deepEqual(a,b);
  const files=a.files;
  assert.equal(files.filter(e=>e.path.startsWith('assets/')).length,13);
  assert(files.some(e=>e.path==='index.html'));
  const html=readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
  assert.equal([...html.matchAll(/integrity="sha256-/g)].length,12);
  assert(html.includes('id="galaxy"'));
  assert(!html.includes('data-proof='));
  for(const m of html.matchAll(/(?:src|href)="(assets\/[^"]+)" integrity="(sha256-[^"]+)"/g)){
    const bytes=readFileSync(new URL('../dist/'+m[1],import.meta.url));
    assert.equal(m[2],'sha256-'+createHash('sha256').update(bytes).digest('base64'));
  }
});
