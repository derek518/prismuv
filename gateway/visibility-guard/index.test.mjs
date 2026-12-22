import test from 'node:test';
import assert from 'node:assert/strict';
import guard from './index.mjs';
const base='https://prismuv.com/ai-visibility';
test('preserves normal responses and legitimate redirects',async t=>{
  for (const r of [new Response('ok'),Response.redirect('https://prismuv.com/docs',301)]) {
    const f=t.mock.method(globalThis,'fetch',async()=>r);
    assert.equal(await guard.fetch(new Request(base)),r);
    assert.equal(f.mock.callCount(),1);
    f.mock.restore();
  }
});
test('bounded retry keeps parameters and request method, never returns a cached loop',async t=>{
  for(const fail of [true,false]){
    const f=t.mock.method(globalThis,'fetch',async(req,opts)=>{
      if(!opts.cache) return Response.redirect(req.url,301);
      assert.equal(opts.cache,'no-store');
      assert.equal(req.method,'HEAD');
      assert.equal(new URL(req.url).searchParams.get('ref'),'test');
      return fail ? Response.redirect(req.url,301) : new Response(null);
    });
    const result=await guard.fetch(new Request(base+'?ref=test',{method:'HEAD'}));
    assert.equal(result.status,fail?503:200);
    assert.equal(result.headers.get('cache-control'),'no-store');
    assert.equal(f.mock.callCount(),2);
    f.mock.restore();
  }
});
