import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import relay, { Library, publicTarget } from '../worker/relay.js';

const allowed='https://localhost';
const path='https://example.test/sync/'+'b'.repeat(32);

test('Feed relay only builds supported public YouTube requests',()=>{
  const id='UC'+'A'.repeat(22);
  const feed='https://www.youtube.com/feeds/videos.xml?channel_id='+id;
  assert.equal(publicTarget(feed),feed);
  const playlist='https://www.youtube.com/playlist?list=PLabcdefghijklmnopqrstuvwxyz';
  assert.equal(publicTarget(playlist+'&index=4'),playlist);
  assert.equal(publicTarget('https://www.youtube.com/playlist?list=short'),null);
  assert.equal(publicTarget('https://www.youtube.com/@study/videos'),'https://www.youtube.com/@study');
  assert.equal(publicTarget('https://example.test/@study'),null);
  assert.equal(publicTarget('https://www.youtube.com/other'),null);
  assert.equal(publicTarget('https://www.youtube.com/feeds/videos.xml?channel_id=bad'),null);
});

test('Local files can use an opted-in public feed relay but cannot use sync',async()=>{
  const get=url=>new Request(url,{headers:{Origin:'null'}});
  const url='https://example.test/?url=invalid';
  assert.equal((await relay.fetch(get(url),{})).status,403);
  const env={ALLOW_LOCAL_FEEDS:'true',ALLOWED_ORIGINS:allowed};
  const publicRead=await relay.fetch(get(url),env);
  assert.equal(publicRead.status,400);
  assert.equal(publicRead.headers.get('Access-Control-Allow-Origin'),'null');
  assert.equal((await relay.fetch(get(path),env)).status,403);
});

test('SQLite library handles chunking, stale revisions, deletion and origin selection',async()=>{
  const db=new DatabaseSync(':memory:');
  const storage={
    sql:{exec(query,...args){ const st=db.prepare(query); return st.columns().length ? st.all(...args) : st.run(...args); }},
    transactionSync(callback){db.exec('BEGIN');try{const answer=callback();db.exec('COMMIT');return answer;}catch(e){db.exec('ROLLBACK');throw e;}}
  };
  const library=new Library({storage});
  const env={ALLOWED_ORIGINS:allowed,LIBRARIES:{idFromName:s=>s,get:()=>library}};
  const send=(method='GET',data,origin=allowed)=>relay.fetch(new Request(path,{
    method,headers:{Origin:origin},body:data?JSON.stringify(data):undefined
  }),env);
  assert.equal((await send('GET',undefined,'https://other.example')).status,403);
  assert.equal((await send('OPTIONS')).headers.get('Access-Control-Allow-Origin'),allowed);
  assert.deepEqual(await (await send()).json(),{rev:0,data:null});
  const large='a'.repeat(990000);
  assert.equal((await (await send('PUT',{rev:0,data:large})).json()).rev,1);
  const stale=await send('PUT',{rev:0,data:'late'});
  assert.equal(stale.status,409);
  assert.equal((await stale.json()).data,large);
  assert.equal((await send('PUT',{rev:1,data:'small'})).status,200);
  assert.deepEqual(await (await send()).json(),{rev:2,data:'small'});
  assert.equal((await send('DELETE')).status,200);
  assert.deepEqual(await (await send()).json(),{rev:0,data:null});
  db.close();
});

import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

test('Embedded Sheets script handles large and small saves, conflicts and deletion',()=>{
  const code=readFileSync(new URL('../worker/google-sheets-sync.gs',import.meta.url),'utf8');
  const web=readFileSync(new URL('../www/app.js',import.meta.url),'utf8');
  assert.equal(JSON.parse(web.match(/^const SHEETS_SCRIPT = (.*);$/m)[1]).trim(),code.trim());
  let sheet, width=26, locked=false;
  const rows=[];
  const book={
    getSheetByName:()=>sheet,
    insertSheet(){
      sheet={
        getLastRow:()=>rows.length,
        getLastColumn:()=>Math.max(0,...rows.map(r=>r.length)),
        getMaxColumns:()=>width,
        insertColumnsAfter(i,n){ assert.equal(i,width); width+=n; },
        deleteRow(r){ rows.splice(r-1,1); },
        getRange(r,c,h,w){
          assert.ok(c+w-1<=width);
          return {
            setNumberFormat(){},
            getValues:()=>rows.slice(r-1,r-1+h).map(row=>row.slice(c-1,c-1+w)),
            setValues(data){
              assert.equal(data.length,h);
              for(const [i,row] of data.entries()){
                assert.equal(row.length,w);
                const target=rows[r-1+i] ||= [];
                for(const [j,value] of row.entries()) target[c-1+j]=value;
              }
            }
          };
        }
      };
      return sheet;
    }
  };
  const api={
    SpreadsheetApp:{getActiveSpreadsheet:()=>book,flush(){}},
    LockService:{getScriptLock:()=>({
      waitLock(){assert.equal(locked,false);locked=true;},
      releaseLock(){assert.equal(locked,true);locked=false;}
    })},
    ContentService:{MimeType:{JSON:'json'},createTextOutput:s=>({setMimeType:()=>JSON.parse(s)})}
  };
  runInNewContext(code,api);
  const id='f'.repeat(32);
  const get=()=>api.doGet({parameter:{id}});
  const post=o=>api.doPost({postData:{contents:JSON.stringify({id,action:'put',...o})}});
  assert.equal(get().rev,0);
  const blob='a'.repeat(1200000);
  assert.equal(post({data:blob,rev:0}).rev,1);
  assert.equal(get().data,blob);
  assert.equal(post({data:'stale',rev:0}).error,'conflict');
  assert.equal(post({data:'short',rev:1}).rev,2);
  assert.equal(get().data,'short');
  assert.ok(post({action:'delete'}).ok);
  assert.equal(get().data,null);
  assert.equal(locked,false);
});
