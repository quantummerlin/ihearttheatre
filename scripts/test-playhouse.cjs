// Run from the project root with node scripts/test-playhouse.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {pitch} = require('../js/playhouse.js');
function wave(hz,rate) {
  return Float32Array.from({length:4096},(_,i)=>{
    const t = 2*Math.PI*hz*i/rate;
    return .2*Math.sin(t)+.08*Math.sin(2*t)+.03*Math.sin(3*t);
  });
}
for (const rate of [44100,48000,96000]) {
  for (const hz of [196,220,261.63,293.66,329.63,392,440]) {
    assert.ok(Math.abs(1200*Math.log2(pitch(wave(hz,rate),rate)/hz))<5);
  }
}
assert.equal(pitch(new Float32Array(4096),48000),null);

const nodes = {};
const node = id => nodes[id] ||= {style:{},selectedIndex:2, setAttribute(){}};
const modes = ['ear','sing','act'].map(mode=>({dataset:{mode},setAttribute(){}}));
const answers = [1,-1].map(answer=>({dataset:{answer}}));
let stopped = 0, nextFrame, timer, pending;
const mic = {getTracks:()=>[{stop(){stopped++}}]};
const gain = {setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}};
class AudioContext {
  sampleRate=48000;
  currentTime=0;
  resume(){}
  createOscillator(){return {frequency:{},connect:()=>({connect(){}}),start(){},stop(){}}}
  createGain(){return {gain}}
  createMediaStreamSource(){return {connect(){},disconnect(){}}}
  createAnalyser(){return {getFloatTimeDomainData:a=>a.set(wave(261.63,48000))}}
}
const mediaDevices={getUserMedia:async()=>mic};
const storage = new Map();
const sandbox = {
  localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)},
  navigator:{mediaDevices}, window:{AudioContext,addEventListener(){}},
  document:{getElementById:node,querySelectorAll:s=>s==='[data-mode]'?modes:answers,addEventListener(){}},
  requestAnimationFrame:f=>{nextFrame=f},cancelAnimationFrame:()=>{nextFrame=null},
  setTimeout:f=>{timer=f},clearTimeout:()=>{timer=null}, performance:{now:()=>0}
};
vm.runInNewContext(fs.readFileSync('js/playhouse.js','utf8'),sandbox);
async function test(){
  await node('play').onclick();
  timer();
  answers.forEach(b=>b.onclick());
  assert.match(node('status').textContent,/got it/);
  modes[2].onclick();
  const line=node('line').textContent;
  node('feeling').onclick();
  node('next').onclick();
  assert.notEqual(node('line').textContent,line);
  modes[1].onclick();
  await node('start').onclick();
  for(let t=1100;t<=1500;t+=100) nextFrame(t);
  assert.match(node('status').textContent,/caught/);
  assert.equal(stopped,1);
  assert.deepEqual(JSON.parse(storage.get('iht_game_stars_v1')),['ear','act','sing']);
  await node('start').onclick();
  timer();
  assert.equal(stopped,2);
  await node('start').onclick();
  modes[0].onclick();
  assert.equal(stopped,3);
  modes[1].onclick();
  mediaDevices.getUserMedia = ()=>new Promise(resolve=>{pending=resolve});
  const attempt=node('start').onclick();
  await Promise.resolve();
  await Promise.resolve();
  node('stop').onclick();
  pending(mic);
  await attempt;
  assert.equal(stopped,4);
  mediaDevices.getUserMedia=async()=>{throw Error('Denied')};
  await node('start').onclick();
  assert.match(node('status').textContent,/unavailable/);
  console.log('Passed synthetic pitch, listening, acting, singing, timeout, mode change, cancellation and denied mic');
}
test().catch(error=>{console.error(error);process.exitCode=1});
