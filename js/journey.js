'use strict';
const key = 'iht_journey_v1';
const gameKey = 'iht_game_stars_v1';
const questions = [
  'Which moment can you still picture?',
  'Who caught your eye? What did they do?',
  'What would you tell a friend before they go?'
];
const blank = () => ({visits:[], dreams:[], draft:null});
const text = value => typeof value === 'string' && value.length <= 10000;
function visit(v) {
  return v && [v.title,v.date,v.words,...(v.answers || [])].every(text)
    && Array.isArray(v.answers) && v.answers.length === questions.length
    && Number.isInteger(v.step) && v.step >= 0 && v.step <= 4 && typeof v.edited === 'boolean';
}
function valid(book) {
  return book && Array.isArray(book.visits) && book.visits.every(v=>visit(v) && v.title.trim())
    && (book.draft === null || (visit(book.draft) && Number.isInteger(book.draft.index)
        && book.draft.index >= -1 && book.draft.index < book.visits.length))
    && Array.isArray(book.dreams) && book.dreams.every(d=>d && text(d.role) && d.role.trim()
        && text(d.show) && text(d.goal) && Array.isArray(d.log)
        && d.log.every(entry=>entry && text(entry.date) && text(entry.note)));
}
function stars(book,games) {
  return [
    ['First ticket','Add a show to your passport',book.visits.length > 0],
    ['Storyteller','Save a review in your own words',book.visits.some(v=>v.words.trim())],
    ['Big dreams','Choose a dream role',book.dreams.length > 0],
    ['First rehearsal','Remember a practice moment',book.dreams.some(d=>d.log.length)],
    ['Sharp ears','Spot a higher or lower note',games.includes('ear')],
    ['Star voice','Catch a note in Sing',games.includes('sing')],
    ['Scene switch','Try a new feeling in Act',games.includes('act')]
  ];
}
function esc(s) {
  return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
}
function compose(v) {
  return v.answers.map(a=>a.trim()).filter(Boolean).join('\n\n');
}
function journal() {
  const el = id=>document.getElementById(id);
  const page = el('page');
  let dirty = false;
  let book = blank(), snapshot, games = [], blocked = false;
  const today = ()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Australia/Melbourne'}).format(new Date());
  const tell = msg=>{el('notice').textContent = msg;};
  const problem = 'Could not save. Keep this page open and download a copy before leaving.';
  function load() {
    try {
      snapshot = localStorage.getItem(key);
      const data = snapshot === null ? blank() : JSON.parse(snapshot);
      if (!valid(data)) throw Error();
      book = data;
      const badges = JSON.parse(localStorage.getItem(gameKey) || '[]');
      games = Array.isArray(badges) ? badges.filter(text) : [];
    } catch {
      blocked = true;
      tell('This browser could not open your journal. Existing data has been left alone. New work is temporary.');
    }
  }
  function save(msg='') {
    dirty = true;
    try {
      if (blocked || !valid(book)) throw Error();
      if (localStorage.getItem(key) !== snapshot) {
        tell('The journal changed in another tab. Download this copy before reloading.');
        return false;
      }
      const raw = JSON.stringify(book);
      localStorage.setItem(key,raw);
      snapshot = raw;
      dirty = false;
      tell(msg);
      return true;
    } catch { tell(problem); return false; }
  }
  function go(route) {
    if (location.hash === '#'+route) render();
    else location.hash = route;
  }
  function start(index=-1) {
    if (book.draft && index >= 0 && book.draft.index === index) {go('review');return;}
    if (book.draft && !confirm('Replace your unfinished draft?')) return;
    book.draft = index < 0 ? {index,title:'',date:'',answers:['','',''],words:'',step:0,edited:false}
      : {...book.visits[index],answers:[...book.visits[index].answers],index,step:0};
    save();
    go('review');
  }
  function passport() {
    page.innerHTML = `<section><span class="kicker">Admit one · ${book.visits.length} visits</span>
      <h2>My theatre passport</h2>
      <p>Keep a ticket for each show you see. You can write about it now or come back later.</p>
      <div class="row">${book.draft?'<a class="action primary" href="#review">Finish my draft</a>':''}
      <button id="new" class="${book.draft?'':'primary'}">Add a visit</button>
      <a href="whats-on.html">Find a show</a></div></section>
      ${book.visits.map((v,i)=>`<article class="ticket"><small>✦ TICKET ${String(i+1).padStart(3,'0')} · ${esc(v.date || 'My theatre memory')}</small>
      <h3>${esc(v.title)}</h3><p>${esc(v.words)}</p>
      <div class="row stub"><button data-edit="${i}">${v.words?'Edit review':'Write review'}</button>
      <button data-delete="${i}">Remove</button></div></article>`).reverse().join('')}
      ${book.visits.length?'<button id="print">Print passport or save PDF</button>':''}`;
    el('new').onclick=()=>start();
    if (el('print')) el('print').onclick=()=>window.print();
    page.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>start(+b.dataset.edit));
    page.querySelectorAll('[data-delete]').forEach(b=>b.onclick=()=>{
      const i=+b.dataset.delete;
      if (!confirm('Remove this ticket, review and any draft for this visit?')) return;
      book.visits.splice(i,1);
      if (book.draft?.index===i) book.draft=null;
      else if (book.draft?.index>i) book.draft.index--;
      save('Ticket removed.'); render();
    });
  }
  function review() {
    const v = book.draft ||= {index:-1,title:'',date:'',answers:['','',''],words:'',step:0,edited:false};
    const n=v.step;
    page.innerHTML=`<section><span class="kicker">${n===0?'Your ticket':n===4?'Read it back':'Question '+n+' of 3'}</span>
      <h2>${n===0?'What did you see?':esc(v.title)}</h2>
      <form id="editor">
      ${n===0?`<label>Show name<input required id="title" maxlength="150" value="${esc(v.title)}"></label>
        <label>When did you go? (optional)<input type="date" id="date" max="${today()}" value="${esc(v.date)}"></label>`:
        `<label>${n===4?'My review · change anything you like':questions[n-1]}
        <textarea rows="${n===4?9:5}" id="words" maxlength="${n===4?6000:1000}">${esc(n===4?v.words:v.answers[n-1])}</textarea></label>`}
      ${n===4 && v.edited?'<p><button type="button" id="compose">Rebuild from my answers</button></p>':''}
      <div class="row">
      ${n?'<button type="button" id="back">Back</button>':''}
      <button class="primary">${n===4?'Save to passport':n===0?'Write my review':'Next'}</button>
      ${n===0?'<button id="ticket" type="submit">Just save my ticket</button>':''}</div>
      </form>
      <p class="muted">${n===4?'Nothing is published. Show a grown-up when you’re ready.':n?'Skip any question by tapping Next.':'Use a separate ticket for every visit.'}</p>
      <button id="discard">Discard draft</button></section>`;
    const capture=()=>{
      if (!n) {v.title=el('title').value; v.date=el('date').value;}
      else if(n===4) {v.words=el('words').value; v.edited=v.words!==compose(v);}
      else {v.answers[n-1]=el('words').value; if(!v.edited) v.words=compose(v);}
    };
    el('editor').oninput=()=>{capture();save('Draft saved in this browser.');};
    el('editor').onsubmit=e=>{
      e.preventDefault();capture();
      if(!v.title.trim()) {tell('Add the show name first.');return;}
      if(n===4 || e.submitter?.id==='ticket') {
        const {index,...record}=v;
        record.title=record.title.trim();record.words=record.words.trim();
        if(index<0) book.visits.push(record); else book.visits[index]=record;
        book.draft=null;save(index<0?'Ticket added to your passport.':'Ticket updated.');go('passport');
      } else {v.step++;save();render();}
    };
    if(n) el('back').onclick=()=>{capture();v.step--;save();render();};
    if(el('compose')) el('compose').onclick=()=>{
      if(confirm('Replace the edited review with your original answers?')) {
        v.words=compose(v);v.edited=false;save();render();
      }
    };
    el('discard').onclick=()=>{if(confirm('Discard this draft? Saved tickets will stay.')) {
      book.draft=null;save();go('passport');
    }};
  }
  function dreams() {
    let saved=[];
    try {
      const roles=JSON.parse(localStorage.getItem('iht_career_builder_v2')||'{}').saved;
      if(Array.isArray(roles)) saved=roles.filter(r=>r && text(r.roleName) && text(r.musicalTitle));
    } catch {}
    page.innerHTML=`<section><span class="kicker">My rehearsal room</span>
      <h2>Who would you love to play?</h2>
      <p>Pick a character you love, even if the role is years away.</p>
      ${saved.length?`<div class="row">${saved.map((r,i)=>`<button data-pick="${i}">${esc(r.roleName)} · ${esc(r.musicalTitle)}</button>`).join('')}</div>`:''}
      <a href="career-builder.html#matches">Find and save roles in Career Builder</a>
      <form id="addRole">
        <label>Character<input id="role" maxlength="140" required></label>
        <label>Show (optional)<input id="show" maxlength="150"></label>
        <label>One thing I want to try<input id="goal" maxlength="250" placeholder="Say a line as if I’m hiding a secret"></label>
        <button class="primary">Add dream role</button>
      </form></section>
      ${book.dreams.map((d,i)=>`<article>
        <span class="kicker">${esc(d.show || 'Dream role')}</span><h3>${esc(d.role)}</h3>
        <form data-practice="${i}">
        <label>My next step<input name="goal" maxlength="250" value="${esc(d.goal)}"></label>
        <div class="row"><a href="playhouse.html">Practise in Playhouse</a><button type="submit" value="goal">Save goal</button></div>
        <label>What did you try or notice?<textarea rows="2" maxlength="800" name="note"></textarea></label>
        <button class="primary" type="submit" value="log">Remember this practice</button>
        </form>
        ${d.log.map((l,k)=>`<p><small>${esc(l.date)}</small><br>${esc(l.note)}</p><button data-log="${i},${k}">Remove note</button>`).reverse().join('')}
        <p><button data-remove="${i}">Remove role</button></p></article>`).join('')}`;
    page.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{
      const r=saved[b.dataset.pick]; el('role').value=r.roleName;el('show').value=r.musicalTitle;el('goal').focus();
    });
    el('addRole').onsubmit=e=>{
      e.preventDefault();
      const [role,show,goal]=['role','show','goal'].map(id=>el(id).value.trim());
      if(!role) return tell('Enter a character first.');
      if(book.dreams.some(d=>d.role.toLowerCase()===role.toLowerCase() && d.show.toLowerCase()===show.toLowerCase()))
        return tell('This character is already in your dream roles.');
      book.dreams.unshift({role,show,goal,log:[]});save('Dream role added.');render();
    };
    page.querySelectorAll('[data-practice]').forEach(f=>f.onsubmit=e=>{
      e.preventDefault();
      const d=book.dreams[f.dataset.practice], fields=f.elements;
      const log=e.submitter?.value==='log';
      if(log && !fields.note.value.trim()) {fields.note.focus();return;}
      d.goal=fields.goal.value.trim();
      if(!log) {save('Goal saved.');return;}
      d.log.push({date:today(),note:fields.note.value.trim()});
      save('Practice added.');render();
    });
    page.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{
      if(confirm('Remove this dream role and all its practice notes? Career Builder will keep its saved roles.')){
        book.dreams.splice(+b.dataset.remove,1);save('Role removed.');render();
      }
    });
    page.querySelectorAll('[data-log]').forEach(b=>b.onclick=()=>{
      const [i,k]=b.dataset.log.split(',');
      if(confirm('Remove this practice note?')) {book.dreams[i].log.splice(k,1);save('Note removed.');render();}
    });
  }
  function awards() {
    page.innerHTML=`<section><h2>My stars</h2><p>Little things you’ve tried. Explore them in any order, at your own pace.</p>
      <div class="grid">${stars(book,games).map(([name,how,earned])=>`<article class="${earned?'earned':''}">
      <div class="medal" aria-hidden="true">${earned?'★':'☆'}</div>
      <h3>${name}</h3><small>${earned?'Earned':how}</small></article>`).join('')}</div>
      <p><a href="playhouse.html">Play a game</a></p></section>`;
  }
  function render() {
    const routes={passport,review,dreams,stars:awards};
    const part=location.hash.slice(1);
    const route=Object.hasOwn(routes,part)?part:'passport';
    document.querySelectorAll('nav a').forEach(a=>{
      if(a.hash==='#'+route) a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    });
    routes[route]();
    page.focus({preventScroll:true});
    window.scrollTo(0,0);
  }
  el('backup').onclick=()=>{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify({version:1,book,games})],{type:'application/json'}));
    a.download='theatre-journal-'+today()+'.json';
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  };
  el('restore').onchange=async e=>{
    const file=e.target.files[0]; e.target.value='';
    if(!file) return;
    try {
      if(file.size>20000000) throw Error();
      const data=JSON.parse(await file.text());
      if(data.version!==1 || !valid(data.book) || !Array.isArray(data.games) || !data.games.every(text)) throw Error();
      if(!confirm('Replace your journal and stars with this copy? Download a backup first if you want to keep today’s work.')) return;
      const original=book;
      book=data.book;
      if(!save('Journal restored.')) {book=original;return;}
      games=data.games;
      try {localStorage.setItem(gameKey,JSON.stringify(games));}
      catch {tell('Journal restored. Game stars could not be saved.');}
      go('passport');
    } catch {tell('Choose a valid theatre journal backup.');}
  };
  window.addEventListener('hashchange',render);
  window.addEventListener('pageshow',e=>{if(e.persisted && !blocked && !dirty){load();render();}});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>{});
  load();render();
}
if(typeof document!=='undefined') journal();
if(typeof module!=='undefined') module.exports={blank,valid,stars,compose,esc};
