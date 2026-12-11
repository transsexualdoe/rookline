import {parseGames,legalMoves} from './chess.js';
import {rateMove} from './ratings.js';
import {drawBoard} from './board.js';
import {analyzeGame,DEFAULT_ENGINE_NAME} from './engine.js';
import {icon,esc,fillIcons,ratingBadge,ratingColors,ratingStyle} from './ui.js';
import {setupDialogs} from './dialogs.js';
const $=id=>document.getElementById(id);
let game, collection=[], ply=0, flipped=false, sample=false, branch=null, selected='', candidates=[];
let positions=[], ratings=[], settings={depth:12,engine:null}, provenance='', job=null, timer=null, sampleData;
const dialogs=setupDialogs({getSettings:()=>settings,onSettings:next=>{settings=next;render()},onImport:(g,all)=>install(g,all),onSample:()=>openSample()});
const moveLabel=m=>m.number+(m.color==='w'?'. ':'… ')+m.san;
const lineLabel=moves=>moves.map((m,i)=>m.color==='w'||i===0?moveLabel(m):m.san).join(' ');
const clean=x=>x&&x!=='?'&&x!=='-'?x:'';
function notice(msg){$('notice').hidden=!msg;$('notice').innerHTML=esc(msg)+(msg?'<button data-action="dismiss" aria-label="Dismiss">'+icon('x')+'</button>':'')}
function stop(){if(timer){clearInterval(timer);timer=null}}
function cancel(){if(job){job.abort();job=null;$('progress').hidden=true}}
function install(g,all,isSample=false,results=[]){
  stop();cancel();notice('');game=g;collection=all;sample=isSample;positions=results;ratings=[];branch=null;selected='';ply=isSample?Math.min(18,g.moves.length):0;
  provenance=isSample?'Stockfish 19 Lite · Depth 12':'';render();
}
async function openSample(){
  if(!sampleData){
    const read=async(url,type)=>{const r=await fetch(url);if(!r.ok)throw Error('Could not load '+url);return r[type]()};
    const [pgn,data]=await Promise.all([read('./sample.pgn','text'),read('./sample-analysis.json','json')]);
    const g=parseGames(pgn)[0];sampleData={g,positions:data.positions?.every((p,i)=>p.fen===g.fens[i])?data.positions:[]};
  }
  install(sampleData.g,[sampleData.g],true,sampleData.positions);
}
function getRating(i){if(i<0||i>=game.moves.length)return null;return ratings[i]??=rateMove(game,i,positions[i],positions[i+1])}
function position(){return branch?(branch.index?branch.moves[branch.index-1].after:branch.start):game.fens[ply]}
function player(color){
  const white=color==='w',head=game.headers,result=head.Result,win=result===(white?'1-0':'0-1'),draw=result==='1/2-1/2';
  return '<span class="avatar '+(white?'':'black')+'">'+icon('pawn')+'</span><div class="player-text"><div class="player-name">'+esc(clean(head[white?'White':'Black'])||(white?'White player':'Black player'))+'</div><div class="player-color">'+(white?'White':'Black')+'</div></div>'+(win||draw||['1-0','0-1'].includes(result)?'<span aria-label="Game score" class="result-pill '+(win?'winner':'')+'">'+(win?'1':draw?'½':'0')+'</span>':'');
}
function scoreAt(i){
  const p=positions[i],s=p?.lines[0]?.score;if(!s)return null;
  const sign=p.fen.split(' ')[1]==='w'?1:-1;
  if(s.type==='mate'){const winner=(s.value>0?1:-1)*sign;return {graph:winner*7,label:s.value===0?'Mate':(winner>0?'+':'−')+'M'+Math.abs(s.value)}}
  const n=s.value*sign/100;return {graph:Math.min(7,Math.max(-7,n)),label:(n>0?'+':'')+n.toFixed(2)};
}
function boardOnly(){
  const m=branch?branch.moves[branch.index-1]:game.moves[ply-1],r=!branch&&getRating(ply-1);
  drawBoard($('board'),{fen:position(),flipped,lastMove:m?.uci,mark:r&&r.key!=='unrated'?{...r,color:ratingColors[r.key]?.[0]}:null,selected,targets:candidates.map(x=>x.to),onSquare:square});
  const i=branch?game.fens.indexOf(position()):ply,s=scoreAt(i);
  $('eval-fill').style.height=(s?50+s.graph*6.8:50)+'%';$('eval-bar').classList.toggle('reversed',flipped);$('eval-bar').setAttribute('aria-label','White evaluation '+(s?.label||'unavailable'));
  $('eval-bar').title='White evaluation '+(s?.label||'unavailable');
}
function render(){
  if(!game)return;const h=game.headers,r=getRating(ply-1),m=game.moves[ply-1];
  $('sample-tag').hidden=!sample;
  const meta=[sample?'The Opera Game':clean(h.Event)||'Imported game',sample?'Paris, 1858':[clean(h.Site),clean(h.Date)?.slice(0,4)].filter(Boolean).join(', '),clean(h.TimeControl)?'Time control '+h.TimeControl:''].filter(Boolean).map(esc);
  $('game-meta').innerHTML=meta.join('<b>·</b>')+(collection.length>1?' <button class="inline" data-action="choose">Choose game ('+collection.length+')</button>':'');
  $('player-top').innerHTML=player(flipped?'w':'b');$('player-bottom').innerHTML=player(flipped?'b':'w');boardOnly();
  $('insight-side').textContent=m?(m.color==='w'?'White':'Black')+' · Move '+m.number:'Starting position';
  $('insight-body').innerHTML=m?'<div class="move-line"><span class="move-san">'+esc(moveLabel(m))+'</span>'+ratingBadge(r)+'</div><p class="insight-text">'+esc(r.explanation)+'</p>'+(r.line.length?'<div class="variation"><div><div class="small-caps">Engine line</div><div class="pv-text" title="'+esc(lineLabel(r.line))+'">'+esc(lineLabel(r.line.slice(0,5)))+'</div></div><button class="explore" data-action="line">'+icon('branch')+'Explore line</button></div><button class="inline compare-link" data-action="played">Compare played line '+icon('next')+'</button>':''):'<p class="quiet">Select a move to see how it changed the game.</p>';
  chart();moveList();$('branch-bar').hidden=!branch;if(branch){$('branch-label').textContent=branch.name;$('branch-count').textContent=branch.index+' / '+branch.moves.length}
  const i=branch?branch.index:ply,len=branch?branch.moves.length:game.moves.length;
  for(const action of ['first','prev','last','next'])document.querySelector('[data-action="'+action+'"]').disabled=['first','prev'].includes(action)?i===0:i===len;
  $('play').innerHTML=icon(timer?'pause':'play');$('play').setAttribute('aria-label',timer?'Pause playback':'Play moves');
  $('engine-status').textContent=provenance||((settings.engine?.name||DEFAULT_ENGINE_NAME)+' · Ready');
  $('analyze').disabled=!!job;$('analyze').querySelector('span').textContent=job?'Analyzing…':'Analyze game';$('result-foot').textContent=(game.moves.at(-1)?.number||0)+' moves · '+(h.Result==='*'?'Unfinished':h.Result||'Unfinished');
}
function chart(){
  const total=game.moves.length;const values=Array.from({length:total+1},(_,i)=>scoreAt(i));
  $('chart-score').textContent=values[ply]?.label||'—';$('chart-score').title='Evaluation for White';
  if(!values.some(Boolean)){$('chart').innerHTML='<p class="chart-empty">Run analysis to see the evaluation across the game.</p>';return}
  const x=i=>23+471*i/Math.max(1,total),y=v=>44-v*5.25;
  const pts=values.flatMap((v,i)=>v?[[x(i),y(v.graph)]]:[]),coords=pts.map(p=>p.join(',')).join(' '),at=values[ply];
  $('chart').innerHTML='<div class="chart-wrap"><svg id="plot" viewBox="0 0 500 90" preserveAspectRatio="none" role="img" aria-label="White evaluation by move. Click to select a position."><defs><linearGradient id="tint" x2="0" y2="1"><stop stop-color="#b6774f" stop-opacity=".29"/><stop offset="1" stop-color="#be9976" stop-opacity=".06"/></linearGradient></defs>'+[5,0,-5].map(n=>'<path d="M23 '+y(n)+'H494" stroke="#ddd9cd" stroke-dasharray="3 4"/><text x="0" y="'+(y(n)+3)+'" font-size="10" fill="#77766b">'+(n>0?'+':'')+n+'</text>').join('')+'<polygon points="'+pts[0][0]+',44 '+coords+' '+pts.at(-1)[0]+',44" fill="url(#tint)"/><polyline points="'+coords+'" fill="none" stroke="#a56540" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-width="2"/>'+(at?'<path d="M'+x(ply)+' 4v77" stroke="#9e6849" stroke-dasharray="3 3"/><circle cx="'+x(ply)+'" cy="'+y(at.graph)+'" r="4" fill="#a15332" stroke="#fffdf5" stroke-width="1.5"/>':'')+'</svg><div class="chart-labels"><span>Start</span><span>Move '+(game.moves.at(-1)?.number||1)+'</span></div></div>';
  $('plot').onclick=e=>{const box=$('plot').getBoundingClientRect();goto(Math.round((((e.clientX-box.left)/box.width)*500-23)/471*total))};
}
function moveList(){
  const el=$('move-list'),old=el.scrollTop,rows=new Map();
  game.moves.forEach((m,i)=>{if(!rows.has(m.number))rows.set(m.number,{});const r=getRating(i);rows.get(m.number)[m.color]='<button class="move-cell '+(i+1===ply?'active':'')+'" data-ply="'+(i+1)+'" aria-label="'+esc(moveLabel(m)+' '+r.label)+'" title="'+esc(r.label)+'">'+esc(m.san)+(r.key!=='unrated'?'<span class="mini-mark" style="'+ratingStyle(r.key)+'">'+esc(r.symbol)+'</span>':'')+'</button>'});
  el.innerHTML=[...rows].map(([n,row])=>'<div class="move-row move-columns"><span class="move-num">'+n+'.</span>'+(row.w||'<span></span>')+(row.b||'<span></span>')+'</div>').join('');el.scrollTop=old;
  const active=el.querySelector('.active');if(active){const b=active.getBoundingClientRect(),a=el.getBoundingClientRect();if(b.bottom>a.bottom||b.top<a.top)el.scrollTop+=b.top-a.top-el.clientHeight/2+17}
}
function endSelection(){selected='';candidates=[]}
function goto(n){stop();branch=null;ply=Math.min(game.moves.length,Math.max(0,n));endSelection();render()}
function step(n){endSelection();if(branch)branch.index=Math.min(branch.moves.length,Math.max(0,n));else ply=Math.min(game.moves.length,Math.max(0,n));render()}
function explore(name,moves,index=1){if(!moves?.length)return;stop();branch={name,moves,index,start:moves[0].before};endSelection();render()}
async function square(s){
  const choices=candidates.filter(m=>m.to===s);
  if(choices.length){
    const m=choices.length===1?choices[0]:await dialogs.choosePromotion(choices);if(!m)return;
    const prefix=branch?branch.moves.slice(0,branch.index):[];explore('Board exploration',[...prefix,m],prefix.length+1);return;
  }
  candidates=s===selected?[]:legalMoves(position()).filter(m=>m.from===s);selected=candidates.length?s:'';boardOnly();
}
async function run(){
  if(job)return;const controller=new AbortController();job=controller;const {depth,engine}=settings;notice('');$('progress').hidden=false;$('progress-text').textContent='Starting '+(engine?.name||DEFAULT_ENGINE_NAME)+'…';$('progress-meter').value=0;render();
  try{
    const next=await analyzeGame({fens:game.fens,moves:game.moves,depth,engine,signal:controller.signal,onProgress:({completed,total})=>{$('progress-text').textContent='Depth '+depth+' · Position '+completed+' of '+total;$('progress-meter').value=completed/total}});
    if(job!==controller)return;positions=next;ratings=[];provenance=(engine?.name||DEFAULT_ENGINE_NAME)+' · Depth '+depth;notice('Analysis complete. Select a move to review it.');
  }catch(e){if(job===controller)notice(e.name==='AbortError'?'Analysis canceled.':e.message)}
  finally{if(job===controller){job=null;$('progress').hidden=true;render()}}
}
function action(a){
  const idx=branch?branch.index:ply,max=branch?branch.moves.length:game.moves.length;
  if(['prev','next','first','last'].includes(a)){stop();step(a==='first'?0:a==='last'?max:idx+(a==='next'?1:-1));return}
  if(a==='play'){if(timer){stop();render();return}if(idx===max)step(0);timer=setInterval(()=>{const pos=branch?branch.index:ply;if(pos+1>=max)stop();step(pos+1)},900);render()}
  if(a==='flip'){flipped=!flipped;render()}
  if(a==='return')goto(ply);
  if(a==='line')explore('Engine line',getRating(ply-1).line);
  if(a==='played')explore('Played game line',game.moves.slice(ply-1));
  if(a==='critical'){for(let d=1;d<=game.moves.length;d++){const i=(ply+d-1)%game.moves.length;if(['mistake','blunder'].includes(getRating(i).key)){goto(i+1);return}}notice(positions.length?'No mistakes or blunders at this analysis depth.':'Analyze the game first to find mistakes and blunders.')}
  if(a==='analyze')run();if(a==='cancel'){cancel();notice('Analysis canceled.');render()}
  if(a==='import'||a==='choose'){stop();dialogs.openImport(a==='choose'?collection:undefined)}
  if(a==='settings'){stop();dialogs.openSettings()}if(a==='guide'){stop();dialogs.openGuide()}
  if(a==='dismiss')notice('');
}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!game)return;if(b.dataset.ply)goto(Number(b.dataset.ply));else if(b.dataset.action)action(b.dataset.action)});
document.addEventListener('keydown',e=>{if(!game||$('modal').open||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.target.matches('input,textarea,select'))return;const a={ArrowLeft:'prev',ArrowRight:'next',Home:'first',End:'last',f:'flip',Escape:'return'}[e.key];if(a){e.preventDefault();action(a)}});
fillIcons();openSample().catch(e=>{notice(e.message);dialogs.openImport()});
