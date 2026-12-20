/* Service-worker BEHAVIOUR SIMULATION in Node; not a native browser/PWA test.
   Uses the actual sw.js and actual package files. No network or filesystem writes.
   Run with Node 18+: node --test offline.test.cjs
   Optional: STUEFORM_APP_DIR=/path/to/unpacked/app node --test offline.test.cjs */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const APP = [process.env.STUEFORM_APP_DIR, path.resolve(__dirname, '..'), path.resolve(__dirname, '../stueform-v1.3')]
  .filter(Boolean).find(directory => fs.existsSync(path.join(directory, 'sw.js')));
assert.ok(APP, 'Set STUEFORM_APP_DIR to the unpacked StueForm app.');
const SCRIPT = fs.readFileSync(path.join(APP, 'sw.js'), 'utf8');
const HTML = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
const CATALOG = require(path.join(APP, 'exercises.js'));
const SCOPE = 'https://stueform.test/Stueform/';
const VERSION = new URL([...HTML.matchAll(/<script\b[^>]*src=["']([^"']+)["']/gi)][0][1], SCOPE).searchParams.get('v');
const NEW_IMAGES = ['aroundworld', 'hammercurl', 'planktap', 'reversecrunch', 'suitcasecrunch', 'suitcasesquat', 'triceps'];

function makeWorker({ missingPath = null } = {}) {
  const listeners = new Map(), storage = new Map(), requests = [], opens = [];
  let online = true, skipWaitingCalls = 0, claimCalls = 0;
  const urlOf = value => new URL(typeof value === 'string' ? value : value.url || value.href, SCOPE).href;
  const keyOf = (value, ignoreSearch) => {
    const url = new URL(urlOf(value));
    if (ignoreSearch) url.search = '';
    return url.href;
  };
  async function fakeFetch(request) {
    const url = new URL(urlOf(request));
    requests.push(url.href);
    if (!online) throw new TypeError('Simulated offline connection');
    assert.equal(url.origin, new URL(SCOPE).origin, 'Test must never fetch an external origin');
    assert.ok(url.href.startsWith(SCOPE), 'Test fetch must stay in the application scope');
    const relative = decodeURIComponent(url.pathname.slice(new URL(SCOPE).pathname.length)) || 'index.html';
    const filename = path.resolve(APP, relative);
    assert.ok(filename.startsWith(APP + path.sep), 'Test fetch must stay inside the app directory');
    if (relative === missingPath || !fs.existsSync(filename) || !fs.statSync(filename).isFile()) return new Response('Not found', {status:404});
    const type = /\.html$/.test(relative) ? 'text/html' : /\.js$/.test(relative) ? 'text/javascript' : /\.css$/.test(relative) ? 'text/css' : /\.png$/.test(relative) ? 'image/png' : /\.webp$/.test(relative) ? 'image/webp' : 'application/octet-stream';
    return new Response(fs.readFileSync(filename), {status:200, headers:{'content-type':type}});
  }
  const caches = {
    async open(name) {
      opens.push(name);
      if (!storage.has(name)) storage.set(name, new Map());
      const entries = storage.get(name);
      return {
        // Cache.addAll commits atomically only after every response is successful.
        async addAll(items) {
          const fetched = await Promise.all(items.map(async item => {
            const response = await fakeFetch(item);
            if (!response.ok) throw new TypeError('Cache.addAll received ' + response.status);
            return [keyOf(item), response];
          }));
          fetched.forEach(([key, response]) => entries.set(key, response.clone()));
        },
        async put(request, response) { entries.set(keyOf(request), response.clone()); },
        async match(request, options={}) {
          const wanted = keyOf(request, options.ignoreSearch);
          for (const [key,response] of entries) if (keyOf(key, options.ignoreSearch) === wanted) return response.clone();
          return undefined;
        }
      };
    },
    async keys() { return [...storage.keys()]; },
    async delete(name) { return storage.delete(name); }
  };
  const self = {
    registration:{scope:SCOPE}, location:{origin:new URL(SCOPE).origin},
    addEventListener(type, callback) { listeners.set(type, callback); },
    async skipWaiting() { skipWaitingCalls++; },
    clients:{async claim() { claimCalls++; }}
  };
  vm.runInNewContext(SCRIPT, {self, caches, fetch:fakeFetch, Request, Response, URL, Promise}, {filename:'actual-sw.js'});
  async function lifecycle(type) {
    const waits=[];
    assert.ok(listeners.has(type), 'Actual worker must handle '+type);
    listeners.get(type)({waitUntil(promise) { waits.push(Promise.resolve(promise)); }});
    await Promise.all(waits);
  }
  async function request(url, options={}) {
    let response, intercepted=false;
    listeners.get('fetch')({request:{url:new URL(url,SCOPE).href,method:options.method||'GET',mode:options.mode||'cors'},
      respondWith(promise) { intercepted=true; response=Promise.resolve(promise); }});
    return {intercepted,response:response ? await response : undefined};
  }
  return {
    lifecycle, request, caches, storage, requests, opens,
    setOffline() { online=false; },
    get skipWaitingCalls() { return skipWaitingCalls; },
    get claimCalls() { return claimCalls; },
    message(data) { let reply; listeners.get('message')({data,ports:[{postMessage(value) { reply=value; }}]}); return reply; }
  };
}

test('SIMULATION: installation caches actual HTML resources and every versioned catalog image/guide', async()=>{
  const worker=makeWorker();
  await worker.lifecycle('install');
  assert.equal(worker.skipWaitingCalls,1);
  const name=worker.opens[0];
  assert.equal(name,'stueform-offline-v'+VERSION);
  const cache=await worker.caches.open(name);
  const references=[...HTML.matchAll(/(?:src|href)=["'](\.\/[^"']+)["']/gi)].map(match=>match[1]);
  references.push(...CATALOG.flatMap(exercise=>[exercise.image,exercise.guide]).map(file=>'./'+file+'?v='+VERSION));
  references.push('./assets/squat-home.webp?v='+VERSION);
  for(const reference of new Set(references)) {
    const response=await cache.match(new URL(reference,SCOPE));
    assert.ok(response, 'Missing offline reference: '+reference);
    assert.equal(response.status,200);
    assert.ok((await response.arrayBuffer()).byteLength>0, 'Empty resource: '+reference);
  }
  assert.ok(worker.requests.every(url=>url.startsWith(SCOPE)));
});

test('SIMULATION: a missing illustration rejects installation before skipWaiting and leaves the old cache intact', async()=>{
  const worker=makeWorker({missingPath:'assets/reversecrunch.png'});
  const old=await worker.caches.open('stueform-offline-v1.2');
  await old.put(new URL('./index.html',SCOPE),new Response('Previous working application'));
  await assert.rejects(worker.lifecycle('install'),/Cache\.addAll received 404/);
  assert.equal(worker.skipWaitingCalls,0);
  assert.equal(worker.claimCalls,0);
  assert.equal(await (await old.match(new URL('./index.html',SCOPE))).text(),'Previous working application');
  assert.equal(worker.storage.get('stueform-offline-v'+VERSION).size,0);
});

test('SIMULATION: offline navigation falls back to index.html and all seven new image files remain readable', async()=>{
  const worker=makeWorker();
  await worker.lifecycle('install');
  await worker.lifecycle('activate');
  worker.setOffline();
  const navigation=await worker.request('./a-route-that-is-not-cached?example=1',{mode:'navigate'});
  assert.equal(navigation.intercepted,true);
  assert.equal(navigation.response.status,200);
  assert.match(await navigation.response.text(),/<title>StueForm/);
  const fetchCount=worker.requests.length;
  for(const id of NEW_IMAGES) {
    const result=await worker.request('./assets/'+id+'.png?v='+VERSION);
    assert.equal(result.intercepted,true);
    assert.equal(result.response.status,200);
    const bytes=Buffer.from(await result.response.arrayBuffer());
    assert.ok(bytes.equals(fs.readFileSync(path.join(APP,'assets',id+'.png'))),id+' must equal the actual packaged image');
  }
  assert.equal(worker.requests.length,fetchCount,'Cached illustrations must not need a network request');
});

test('SIMULATION: activation removes only older StueForm offline caches and claims clients', async()=>{
  const worker=makeWorker();
  for(const name of ['stueform-offline-v1.0','stueform-offline-v1.2','unrelated-cache','stueform-user-cache']) await worker.caches.open(name);
  await worker.lifecycle('install');
  await worker.lifecycle('activate');
  assert.deepEqual((await worker.caches.keys()).sort(),['stueform-offline-v'+VERSION,'stueform-user-cache','unrelated-cache'].sort());
  assert.equal(worker.claimCalls,1);
});

test('SIMULATION: worker ignores writes and foreign scopes, and reports its installed version', async()=>{
  const worker=makeWorker();
  await worker.lifecycle('install');
  const requestCount=worker.requests.length,openCount=worker.opens.length;
  for(const [url,method] of [[SCOPE+'app.js','POST'],['https://other.test/Stueform/app.js','GET'],['https://stueform.test/Other/app.js','GET']]) {
    const result=await worker.request(url,{method});
    assert.equal(result.intercepted,false);
    assert.equal(result.response,undefined);
  }
  assert.equal(worker.requests.length,requestCount);
  assert.equal(worker.opens.length,openCount);
  const status=worker.message({type:'STUEFORM_STATUS'});
  assert.equal(status.version,VERSION);
  assert.equal(status.offline,true);
});
