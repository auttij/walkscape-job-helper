const fs=require('fs');const S=__dirname;const R=f=>JSON.parse(fs.readFileSync('assets/data/'+f+'.json'));const YAML=require(process.cwd()+'/node_modules/yaml');
const boards=R('job_boards'),cfg=R('job_config')[0],items=R('items'),themes=R('job_themes');const im=new Map(items.map(i=>[i.id,i]));
const loc={};const tr=k=>{const [f,...p]=k.split('.');loc[f]??=YAML.parse(fs.readFileSync('locales/en/'+f+'.yaml','utf8'));const v=p.reduce((o,x)=>o?.[x],loc[f]);if(typeof v!=='string')throw Error('no name '+k);return v};
const qs=['common','uncommon','rare','epic','legendary'],qm=Object.fromEntries(cfg.qualities.map(q=>[q.quality,q.valueMultiplier]));
const types=[['Materials',['Ores and nuggets','Bars','Rough gems','Cut gems','Logs','Planks','Raw fish','Hides and meat','Plants and ingredients','Other materials']],['Consumables',['Cooked fish','Food','Drinks']],['Crafted gear',['Tools and lights','Weapons and shields','Clothing and armour','Jewellery']]];
const type=i=>{const h=k=>i.keywords.includes(k);
 if(i.type==='consumable')return h('beverage')?'Drinks':h('cookedFish')?'Cooked fish':'Food';
 if(i.type==='material')return h('ore')||h('nugget')?'Ores and nuggets':h('bar')?'Bars':h('rough_gem')?'Rough gems':h('cut_gem')?'Cut gems':h('logs')?'Logs':h('plank')?'Planks':h('fish')?'Raw fish':h('huntingProduct')||h('hide')?'Hides and meat':h('plant')||h('ingredient')?'Plants and ingredients':'Other materials';
 const g=i.gearType;return g==='tool'?'Tools and lights':g==='primary'||g==='secondary'?'Weapons and shields':g==='ring'||g==='neck'?'Jewellery':'Clothing and armour'};
const src=require('./sources.js')(new Set(boards.flatMap(b=>b.goals.map(g=>g.item))),tr),sk=k=>tr('skills.singulars.'+k+'.name');
const out=new Map(),dix={easy:0,'herberts-easy':0,mediocre:1,hard:2,extreme:3};
boards.forEach((b,bi)=>{const rep=b.rewards.find(r=>r.alwaysIncluded).value;const dfs=b.difficulties||cfg.difficulties;const tw=dfs.reduce((a,d)=>a+d.weight,0);
 for(const g of b.goals){const it=im.get(g.item);let e=out.get(it.id);if(!e)out.set(it.id,e={n:tr(it.name),k:tr(it.name).toLowerCase().replace(/[ \-()'"]/g,m=>m===' '||m==='-'?'_':''),t:it.type==='loot'?'':type(it),q:it.type==='loot'?it.quality:'',s:it.type==='loot'?[]:src.get(it.id).skills.map(sk),r:[...src.get(it.id).recipe].map(sk),a:src.get(it.id).act.map(a=>[a.name,a.skills.map(sk).join(', ')]),c:[...src.get(it.id).chest].sort(),i:'data:image/png;base64,'+fs.readFileSync(it.itemIcon).toString('base64'),o:[]});
  for(const d of dfs){if(g.difficulties&&!g.difficulties.includes(d.id))continue;const di=dix[d.id.slice(14)];
   const nJobs=Math.round((b.jobsPerWeek??cfg.jobsPerBoard)*d.weight/tw),nb=d.bonusShare?Math.round(nJobs*b.bonusShare):0;const modes=[];if(nb<nJobs)modes.push(0);if(nb)modes.push(1);
   for(const bo of modes){const T=d.targetValue+rep*d.guaranteedAmount+(bo?d.bonusValue:0);const amt=u=>Math.max(1,Math.round(T/u));
    if(it.type==='crafted'){const m=q=>g.qualityValueMultipliers?.[q]??qm[q];const tot=qs.reduce((a,q)=>a+d.qualityChances[q],0);
     qs.forEach((q,qi)=>{if(!d.qualityChances[q])return;const n=amt(g.value*m(q));e.o.push([bi,di,bo,0,qi,Math.round(100*d.qualityChances[q]/tot),n,qs.slice(qi+1).map((a,k)=>[qi+1+k,Math.max(1,Math.ceil(n*m(q)/m(a)-1e-9))])])});
    }else{const can=it.type!=='loot'&&g.allowFines!==false;const fc=g.onlyFines?100:can?100*(g.fineChance??cfg.fineChance):0;
     if(fc<100)e.o.push([bi,di,bo,0,-1,100-fc,amt(g.value),[]]);if(fc)e.o.push([bi,di,bo,1,-1,fc,amt(g.value*(g.fineValueMultiplier??cfg.fineValueMultiplier)),[]]);}
   }}}});
// self check against the live weeks with the current data
const uuid=s=>s.match(/[0-9a-f]{8}-[0-9a-f-]{27}$/)[0];const byU=new Map([...out].map(([k,v])=>[uuid(k),v]));let ok=0,bad=[];
for(let w=151;w<=155;w++)for(const j of JSON.parse(fs.readFileSync(S+'/weeks/'+w+'.json')).jobs){const g=j.goals[0],e=byU.get(uuid(g.item.id)),bi=boards.findIndex(b=>uuid(b.id)===uuid(j.board_id));
 const alts=JSON.stringify(g.alternatives.map(a=>[qs.indexOf(a.item.quality),a.quantity]));
 e.o.some(o=>o[0]===bi&&o[1]===dix[j.difficulty_id.slice(14)]&&o[2]===+j.bonus&&o[3]===+(g.item.tag==='fine')&&(o[4]<0||o[4]===qs.indexOf(g.item.quality))&&o[6]===g.quantity&&JSON.stringify(o[7])===alts)?ok++:bad.push([w,e.n,g.item.quality,g.quantity,alts].join(' '))}
const list=[...out.values()].map(e=>({...e,o:e.o.sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]||a[3]-b[3]||a[4]-b[4])})).sort((a,b)=>a.n.localeCompare(b.n));
const skills=[...new Set(list.flatMap(e=>e.s))].sort();
// factions with a job board: reputation breakpoint of each level, from the reward progress
const slug=n=>n.toLowerCase().replace(/[ \-()'"]/g,m=>m===' '||m==='-'?'_':'');
const fac=R('factions').map(f=>({n:tr(f.name),k:slug(tr(f.name)),i:'data:image/png;base64,'+fs.readFileSync(f.iconText).toString('base64'),
 l:R('reward_progress').flatMap(p=>p.requirements.flatMap(g=>g.requirements)).filter(r=>r.requirement.gameDataId&&r.requirement.gameDataId===f.reputation).map(r=>+JSON.parse(r.requirement.data).double).sort((a,b)=>a-b),
 b:boards.flatMap((b,i)=>b.faction===f.id?[i]:[])})).filter(f=>f.b.length).sort((a,b)=>b.l.length-a.l.length);
const lv=boards.map(b=>{const o=[null,null,null,null];(b.difficulties||cfg.difficulties).forEach(d=>o[dix[d.id.slice(14)]]=d.requiredLevel);return o});
console.log(fac.map(f=>[f.n,f.k,f.l.join(),f.b.join()].join(' | ')),JSON.stringify(lv));
const data={fac,lv,boards:boards.map(b=>tr(b.name).replace(/( combined)? job board$/,'')),types,skills,items:list};
const names=list.map(e=>e.n);console.log({items:list.length,ok,bad:bad.length,dupNames:names.filter((n,i)=>names.indexOf(n)!==i),noSkill:list.filter(e=>!e.s.length&&!e.q).map(e=>e.n),noSource:list.filter(e=>!e.r.length&&!e.a.length&&!e.c.length).map(e=>e.n),markup:names.filter(n=>/[<{]/.test(n)),boards:data.boards});console.log(bad.slice(0,10));
for(const t of types.flatMap(t=>t[1]))console.log(t,':',list.filter(e=>e.t===t).map(e=>e.n).join(', '));
fs.writeFileSync(S+'/job-board-items.html',fs.readFileSync(S+'/template.html','utf8').replace('__DATA__',()=>JSON.stringify(data).replace(/</g,'\\u003c')));
