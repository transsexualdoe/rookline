const paths = {
  upload:'<path d="M12 15V3m-5 5 5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/>',
  book:'<path d="M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1zM12 6v14"/>',
  sliders:'<path d="M3 7h6m4 0h8M3 17h11m4 0h3"/><circle cx="11" cy="7" r="2"/><circle cx="16" cy="17" r="2"/>',
  activity:'<path d="M2 12h5l3-8 4 16 3-8h5"/>',
  first:'<path d="M5 5v14m13-13-7 6 7 6"/>',last:'<path d="M19 5v14M6 6l7 6-7 6"/>',
  prev:'<path d="m15 5-7 7 7 7"/>',next:'<path d="m9 5 7 7-7 7"/>',
  play:'<path d="m7 4 12 8-12 8z" fill="currentColor" stroke-width="1"/>',pause:'<path d="M8 5v14m8-14v14" stroke-width="4"/>',
  flip:'<path d="M4 8h14l-3-3m5 11H6l3 3M5 8v4m14 4v-4"/>',
  branch:'<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="6" r="2"/><path d="M6 7v10m0-4c8 0 12-1 12-5"/>',
  return:'<path d="m9 5-6 6 6 5m-6-5h12a4 4 0 0 1 4 4v3"/>',
  keyboard:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M5 9h1m3 0h1m3 0h1m3 0h1M5 12h1m3 0h1m3 0h1m3 0h1m-10 3h8"/>',
  focus:'<path d="m12 2 2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4Z"/><circle cx="12" cy="12" r="1"/>',
  chart:'<path d="M3 4v16h18M6 15l4-5 4 2 6-7"/>',
  list:'<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4" cy="6" r=".7"/><circle cx="4" cy="12" r=".7"/><circle cx="4" cy="18" r=".7"/>',
  skip:'<path d="m4 6 6 6-6 6m7-12 6 6-6 6m9-12v12"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-11v1"/>',
  x:'<path d="m6 6 12 12M6 18 18 6"/>',check:'<path d="m4 12 5 5L20 6"/>',
  pawn:'<path d="M9.8 10a3.7 3.7 0 1 1 4.4 0l1 3h-1c0 3 1.5 4.5 3.8 6H6c2.3-1.5 3.8-3 3.8-6h-1zM5 21h14"/>',
  crown:'<path d="m3 7 4 3 5-6 5 6 4-3-2 10H5zM6 20h12"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>'
};
export function icon(name){return '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">'+(paths[name]||'')+'</svg>'}
export function esc(text){return String(text??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))}
export const ratingColors={brilliant:['#247f79','#dceee8'],great:['#367493','#dfeef2'],best:['#547a42','#e6efdf'],excellent:['#66834f','#e9efdf'],good:['#738365','#edf0e3'],inaccuracy:['#996c20','#f7eed0'],mistake:['#b15b25','#f7e7d6'],blunder:['#a74438','#f5e1db'],forced:['#716e83','#eeebf1']};
export function ratingStyle(key){const [tone,wash]=ratingColors[key]||['#6f7369','#ecece5'];return '--tone:'+tone+';--wash:'+wash}
export function ratingBadge(r){return '<span class="rating" style="'+ratingStyle(r.key)+'"><span class="rating-sign">'+esc(r.symbol)+'</span>'+esc(r.label)+'</span>'}
export function fillIcons(root=document){root.querySelectorAll('i[data-icon]').forEach(node=>{node.outerHTML=icon(node.dataset.icon)})}
