// Run from the repository root with node scripts/test-matching.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = path => fs.readFileSync(path, 'utf8');
const html = read('career-builder.html');
const code = html.split('<script>').pop().split('</script>')[0];
const elements = new Map();
function element(id) {
  if (!elements.has(id)) elements.set(id, {
    classList: { add(){}, remove(){}, toggle(){} }, style: {},
    querySelectorAll: () => [], checkValidity: () => true, setCustomValidity(){}
  });
  return elements.get(id);
}
let requests = 0;
const storage = new Map();
const ctx = vm.createContext({
  document: { addEventListener(){}, getElementById: element, querySelector: () => null, querySelectorAll: () => [] },
  window: { location: { search: '?musical=annie&role=annie-annie' } },
  URLSearchParams, setTimeout(){}, clearTimeout(){},
  localStorage: { getItem: k => storage.get(k), setItem: (k,v) => storage.set(k,v) },
  fetch: async path => {
    assert.ok(++requests <= 100);
    return {ok:true, json:async () => JSON.parse(read(path))};
  }
});
const run = s => vm.runInContext(s, ctx);
run(code);
async function test() {
  run("Object.assign(appState.profile,{age:'9',vocal_type:'child-treble',experience:'first-show'})");
  await Promise.all([run("switchTab('matches')"),run("runMatching()")]);
  const index = JSON.parse(read('data/musicals-index.json'));
  assert.equal(requests, index.length + 1);
  assert.equal(run('allMatchedRoles.length'), index.reduce((n,m) =>
    n + JSON.parse(read('data/musicals/' + m.id + '.json')).roles.length,0));
  assert.equal(run('matchFilter'), 'age');
  const roles = run('allMatchedRoles.filter(r => fitsAge(r,9))');
  assert.equal(roles[0].roleId, 'annie-annie');
  assert.ok(roles.every(r => r.ageRange.min <= 9 && r.ageRange.max >= 9));
  assert.equal((element('matches-list').innerHTML.match(/class="role-match-card/g)||[]).length, roles.length);
  for (const filter of ['lead','supporting','high-score']) {
    run("filterMatches('" + filter + "')");
    assert.ok(!element('matches-list').innerHTML.includes('card-42nd-street-42nd-peggy'));
    assert.ok(Number(element('matchCount').textContent) <= roles.length);
  }
  assert.equal(run("getUserVocalFamily('mezzo-soprano')"), 'mezzo');
  assert.equal(run("scoreVocal('soprano','mezzo-soprano')"), 2);
  assert.equal(run("compareRange({range_low:'B3',range_high:'A#5'},'C4-Bb5')"),true);
  assert.equal(run("compareRange({range_low:'C4',range_high:'A5'},'C4-Bb5')"),false);
  assert.equal(run("compareRange({},'C4-Bb5')"),null);
  run("toggleSave('annie','annie-annie','Annie','Annie','soprano','lead',true); appState.saved=[]; loadAppState()");
  assert.equal(run('appState.saved[0].roleId'),'annie-annie');
  run("appState.profile.age='25'; invalidateMatches()");
  await run("switchTab('matches')");
  assert.equal(run('matchFilter'),'all');
  assert.equal(requests,index.length + 1);
  console.log('Passed:', roles.length, 'age-nine roles out of',run('allMatchedRoles.length'));
}
test().catch(err => {console.error(err);process.exitCode=1});
