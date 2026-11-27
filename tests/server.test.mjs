import test from 'node:test';
import assert from 'node:assert/strict';
import handler,{validate,allow} from '../api/assistant.js';
test('validates input limits and shape',()=>{assert.equal(validate(null),null);assert.equal(validate({question:'x'.repeat(301),context:'a'}),null);assert.equal(validate({question:'a',context:[]} ),null);assert.deepEqual(validate({question:'<hi>',context:'test'}),{question:'hi',context:'test'});});
test('rate limit expires',()=>{for(let i=0;i<5;i++)assert.equal(allow('test',1000),true);assert.equal(allow('test',1000),false);assert.equal(allow('test',61000),true);});
function res(){return {code:0,headers:{},setHeader(k,v){this.headers[k]=v;},status(c){this.code=c;return this;},json(v){this.body=v;return this;}};}
test('rejects invalid method, content type, origin and body',async()=>{for(const [req,code] of [[{method:'GET',headers:{}},405],[{method:'POST',headers:{}},415],[{method:'POST',headers:{'content-type':'application/json',origin:'https://evil.test',host:'example.com'}},403],[{method:'POST',headers:{'content-type':'application/json'},body:{}},400]]){const r=res();await handler(req,r);assert.equal(r.code,code);}});
