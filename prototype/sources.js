// Where each job item comes from: recipe skill, activities (with yield per 1000 steps) and chests
const fs=require('fs');const R=f=>JSON.parse(fs.readFileSync('assets/data/'+f+'.json'));
// Ids of loot tables to leave out. They are internal, so they are in a file that is not in git
const hiddenFile=__dirname+'/hidden-loot-tables.json';
if(!fs.existsSync(hiddenFile))throw Error('Missing prototype/hidden-loot-tables.json, see README.md');
const hidden=JSON.parse(fs.readFileSync(hiddenFile));
module.exports=(ids,tr)=>{
 const lt=new Map(R('loot_tables').filter(t=>!hidden.includes(t.id)).map(t=>[t.id,t])),src=new Map([...ids].map(i=>[i,{recipe:new Set(),act:[],chest:new Set()}]));
 const drops=(T,m=1)=>{const r=T.tableRows||[],tot=r.reduce((a,x)=>a+x.rowWeight,0)||1;return [...r.map(x=>[x.rowItemID,m*(1-(T.noDropChance||0))*x.rowWeight/tot*((x.rowMinimumAmount||1)+(x.rowMaximumAmount||1))/2]),...(T.subTables||[]).flatMap(s=>drops(s,m))]};
 for(const a of R('activities')){if(!a.tables)continue;const y=new Map();for(const g of a.tables)for(const t of g.tables||[]){const T=lt.get(t);if(T)for(const [i,n] of drops(T,g.rollAmount||1))if(src.has(i))y.set(i,(y.get(i)||0)+n)}
  for(const [i,n] of y)src.get(i).act.push({name:tr(a.name),skills:a.relatedSkillsList||[],y:1000*n/(a.workRequired||1000)})}
 for(const c of R('items'))if(c.type==='container')for(const g of c.tables||[])for(const t of g.tables||[]){const T=lt.get(t);if(T)for(const [i] of drops(T))src.get(i)?.chest.add(tr(c.name))}
 for(const r of R('recipes'))for(const i in r.itemRewards||{})r.relatedSkills.forEach(s=>src.get(i)?.recipe.add(s));
 for(const s of src.values()){s.act.sort((a,b)=>b.y-a.y);
  s.by={};for(const a of s.act)for(const k of a.skills){const b=s.by[k]??={y:0,n:0};b.y=Math.max(b.y,a.y);b.n++}
  const top=Math.max(0,...Object.values(s.by).map(b=>b.y));
  // made items belong to the recipe skill. Gathered items: a skill counts from 25 % of the best yield, or with 3+ activities
  s.skills=s.recipe.size?[...s.recipe]:Object.keys(s.by).filter(k=>s.by[k].y>=top*.25||s.by[k].n>=3)}
 return src};
