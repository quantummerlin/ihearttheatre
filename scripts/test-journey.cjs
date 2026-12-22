// Run from the project root with node scripts/test-journey.cjs
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const {valid, stars} = require('../js/journey.js');
const code = fs.readFileSync('js/journey.js','utf8');
const key = 'iht_journey_v1', careerKey = 'iht_career_builder_v2';
const career = JSON.stringify({saved:[{musicalTitle:'Annie',roleName:'Annie'}],resume:{bio:'Keep me'}});
const storage = new Map([[careerKey,career]]);
const read = () => JSON.parse(storage.get(key));
function openPage(hash) {
  const nodes = {}, events = {}, controls = {};
  const get = id => nodes[id] ||= {value:'',focus(){}};
  const page = get('page');
  page.querySelectorAll = selector => {
    const name = selector.slice(6,-1);
    if (!page.innerHTML.includes('data-'+name+'=')) return [];
    return [controls[name]={dataset:{[name]:'0'},elements:{goal:{value:'Try'},note:{value:'Sang quietly'}}}];
  };
  const sandbox = {
    window:{scrollTo(){},addEventListener:(name,cb)=>events[name]=cb},
    document:{getElementById:get,querySelectorAll:()=>[]},
    navigator:{},location:{get hash(){return hash},set hash(value){hash='#'+value}},confirm:()=>true,
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}
  };
  vm.runInNewContext(code,sandbox);
  return {get,page,events,controls,sandbox};
}
async function test() {
  const submit={preventDefault(){}};
  let ui=openPage('#review');
  ui.get('title').value='The <Garden>';
  ui.get('editor').onsubmit(submit);
  ui.get('words').value='I saw a rabbit!';
  ui.get('editor').oninput();
  ui=openPage('#review');
  assert.match(ui.page.innerHTML,/I saw a rabbit!/);
  for (const answer of ['I saw a rabbit!','','Bring a picnic.']) {
    ui.get('words').value=answer;
    ui.get('editor').onsubmit(submit);
  }
  assert.match(ui.page.innerHTML,/I saw a rabbit!\n\nBring a picnic/);
  ui.get('words').value='My own <words>';
  ui.get('editor').onsubmit(submit);
  assert.equal(read().draft,null);
  ui=openPage('#passport');
  assert.match(ui.page.innerHTML,/My own &lt;words&gt;/);
  ui.controls.edit.onclick();
  ui.events.hashchange();
  ui.get('discard').onclick();
  assert.equal(read().visits[0].words,'My own <words>');
  ui=openPage('#dreams');
  ui.controls.pick.onclick();
  assert.equal(ui.get('role').value,'Annie');
  ui.get('addRole').onsubmit(submit);
  ui.controls.practice.onsubmit({...submit,submitter:{value:'log'}});
  assert.equal(read().dreams[0].log[0].note,'Sang quietly');
  assert.equal(storage.get(careerKey),career);
  assert.equal(stars(read(),['ear','sing','act']).filter(s=>s[2]).length,7);
  assert.equal(valid({visits:[{}],dreams:[],draft:null}),false);
  const backup=JSON.stringify({version:1,book:read(),games:['act']});
  ui.controls.remove.onclick();
  assert.equal(read().dreams.length,0);
  const restore=body=>ui.get('restore').onchange({target:{files:[{text:async()=>body}]}});
  await restore('{}');
  assert.equal(read().dreams.length,0);
  await restore(backup);
  assert.equal(read().dreams.length,1);
  ui=openPage('#passport');
  ui.controls.delete.onclick();
  assert.equal(read().visits.length,0);
  ui=openPage('#review');
  storage.set(key,'different tab');
  ui.get('editor').oninput();
  assert.equal(storage.get(key),'different tab');
  assert.match(ui.get('notice').textContent,/another tab/);
  console.log('Passed journal draft, review, reload, role, practice, awards, restore, deletion and conflict tests');
}
test().catch(e=>{console.error(e);process.exitCode=1});
