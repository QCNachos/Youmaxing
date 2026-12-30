import { addDays, format, parseISO } from 'date-fns';

export const labels = {
  sleep:'Sleep · h', energy:'Energy / 10', mood:'Mood / 10', stress:'Stress / 10',
  minutes:'Active min', steps:'Steps', water:'Water · L', weight:'Weight · lb',
  focusMinutes:'Deep work · min', done:'Tasks completed', protein:'Logged protein · g',
  calories:'Logged food · kcal', distance:'Distance · km', workouts:'Workouts', habits:'Habits · %'
};
export type Metric=keyof typeof labels;
export type Day={date:string; logged:boolean; tasks:number; meals:number; scheduled:number; trainingMinutes?:number} & Partial<Record<Metric,number>>;
export type Sources={
  sessions:{session_day:string|null;completed_at:string|null;duration_minutes:number|null;session_details:unknown}[];
  meals:{logged_at:string|null;calories:number|null;protein:number|null}[];
  tasks:{target_date:string;status:string}[];
  events:{start_date:string;status:string}[];
};
export const shift=(day:string,n:number)=>format(addDays(parseISO(day),n),'yyyy-MM-dd');
export const numberOf=(v:unknown)=>{
  if(typeof v!=='number' && !(typeof v==='string' && v.trim()))return undefined;
  return Number.isFinite(Number(v)) && Number(v)>=0?Number(v):undefined;
};
export function combine(book:Record<string,unknown>,dates:string[],sources:Sources,zone:string){
  const days=dates.map((date):Day=>({date,logged:Boolean(book[date]),tasks:0,meals:0,scheduled:0}));
  const byDate=new Map(days.map(d=>[d.date,d]));
  const formatter=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'});
  const local=(stamp:string|null)=>stamp?formatter.format(new Date(stamp)):'';
  for(const row of sources.sessions){
    const day=byDate.get(row.session_day||local(row.completed_at));
    if(!day)continue;
    const detail=row.session_details as Record<string,unknown>|null;
    const seconds=numberOf(detail?.duration_seconds);
    const minutes=seconds===undefined?numberOf(row.duration_minutes):seconds/60;
    if(minutes!==undefined)day.trainingMinutes=(day.trainingMinutes??0)+minutes;
    const km=numberOf(detail?.distance_km);
    if(km!==undefined)day.distance=(day.distance??0)+km;
    day.workouts=(day.workouts??0)+1;
  }
  for(const meal of sources.meals){
    const d=byDate.get(local(meal.logged_at));
    if(!d)continue;
    d.meals++;
    for(const key of ['protein','calories'] as const){
      const value=numberOf(meal[key]);
      if(value!==undefined)d[key]=(d[key]??0)+value;
    }
  }
  for(const task of sources.tasks){
    const d=byDate.get(task.target_date);
    if(!d||task.status==='cancelled')continue;
    d.tasks++; d.done=(d.done??0)+Number(task.status==='completed');
  }
  for(const event of sources.events){
    const d=byDate.get(local(event.start_date));
    if(d&&event.status!=='cancelled')d.scheduled++;
  }
  for(const day of days){
    const row=(book[day.date]||{}) as Record<string,unknown>;
    for(const key of ['sleep','energy','stress','mood','water','steps','weight','focusMinutes'] as const)
      day[key]=numberOf(row[key]);
    if(day.trainingMinutes!==undefined)day.trainingMinutes=Math.round(day.trainingMinutes);
    // A journal value represents the entire day, including any logged sessions.
    day.minutes=numberOf(row.minutes)??day.trainingMinutes;
    if(Array.isArray(row.checks)&&row.checks.length)
      day.habits=100*row.checks.filter(h=>h?.done===true).length/row.checks.length;
  }
  return days;
}

export const goalKinds={weight:'Weight · lb',minutes:'Active minutes',distance:'Distance · km',workouts:'Workouts',focusMinutes:'Deep work · min',done:'Tasks completed',logged:'Journal days',steps:'Steps',milestone:'Personal milestone'};
export type Goal={name:string;kind:keyof typeof goalKinds;target:number;start:string;due:string;completed:boolean};
export function progress(goal:Goal,history:Day[]){
  const days=history.filter(d=>d.date>=goal.start && d.date<=goal.due);
  const key=goal.kind;
  if(key==='milestone')return {value:Number(goal.completed),percent:goal.completed?100:0};
  if(key==='weight'){
    const points=days.flatMap(d=>d.weight===undefined?[]:[d.weight]);
    if(!points.length)return {value:null,percent:0};
    const value=points[points.length-1],first=points[0];
    return {value,percent:goal.target===first?Number(value===goal.target)*100:100*(value-first)/(goal.target-first)};
  }
  const value=days.reduce((s,d)=>s+Number(d[key]??0),0);
  return {value,percent:100*value/goal.target};
}
export function average(days:Day[],key:Metric){
  const values=days.flatMap(d=>d[key]===undefined?[]:[d[key]]);
  return {count:values.length,value:values.length?values.reduce((a,b)=>a+b,0)/values.length:null};
}
type Pair={date:string;x:number;y:number};
function pearson(pairs:Pair[]){
  const meanX=pairs.reduce((s,p)=>s+p.x,0)/pairs.length;
  const meanY=pairs.reduce((s,p)=>s+p.y,0)/pairs.length;
  let xx=0,yy=0,xy=0;
  for(const p of pairs){
    const x=p.x-meanX,y=p.y-meanY;
    xx+=x*x; yy+=y*y; xy+=x*y;
  }
  if(xx<1e-10 || yy<1e-10)return null;
  return Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy)));
}
export const threshold=14;
export function relationship(days:Day[],a:Metric,b:Metric,lag:number){
  const lookup=new Map(days.map(d=>[d.date,d]));
  const pairs:Pair[]=[];
  for(const day of days){
    const x=day[a],y=lookup.get(shift(day.date,lag))?.[b];
    if(x!==undefined && y!==undefined)pairs.push({date:day.date,x,y});
  }
  const r=pairs.length>=threshold?pearson(pairs):null;
  const unstable=r!==null && pairs.some((_,i)=>{
    const other=pearson(pairs.filter((_,j)=>i!==j));
    return other===null||Math.abs(other-r)>0.2;
  });
  return {pairs,r,unstable};
}
