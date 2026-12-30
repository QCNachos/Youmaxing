'use client';

import { useState,useEffect } from 'react';
import { format } from 'date-fns';
import { useAppStore } from '@/lib/store';

export interface WeightHeightEntry {
  id:string; user_id:string; weight_kg:number|null; height_cm:number|null;
  recorded_date:string; notes:string|null; created_at:string;
}
type Measurement={date:string;weight?:number;height?:number;bodyNotes?:string};
export function WeightHeightTracker({compact=false}:{compact?:boolean;userId?:string}){
  const theme=useAppStore(s=>s.theme);
  const [items,setItems]=useState<Measurement[]>();
  const [error,setError]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    fetch('/api/review?scope=body&day='+format(new Date(),'yyyy-MM-dd'),{signal:controller.signal,cache:'no-store'})
      .then(async res=>{
        if(!res.ok)throw Error();
        setItems((await res.json()).items);
      }).catch(()=>{if(!controller.signal.aborted)setError(true)});
    return ()=>controller.abort();
  },[]);
  const href='/journal.html?theme='+theme;
  const latest=items?.find(x=>x.weight!=null)?.weight;
  const height=items?.find(x=>x.height!=null)?.height;
  return <section className="p-4 rounded-2xl bg-card border space-y-4">
    <h2 className="font-semibold text-lg">Body measurements</h2>
    <p className="text-sm text-muted-foreground">Your journal is shared across Food and Training. Edit any date there.</p>
    {error?<p role="alert">Couldn’t load your measurements.</p>:!items?<p>Loading…</p>:
      <p>{latest!=null?latest+' lb · '+(latest/2.20462262).toFixed(1)+' kg':'No weigh-in yet'}{height!=null?' · '+height+' cm':''}</p>}
    <div className="flex flex-wrap gap-3 text-sm text-primary">
      <a href={href+'#weight'}>Log weight ↗</a><a href={href+'#height'}>Height & notes ↗</a>
    </div>
    <div className="max-h-72 overflow-auto">{items?.slice(0,compact?3:undefined).map(row=>
      <a key={row.date} className="block border-t py-3 text-sm" href={href+'&day='+row.date+'#weight'}>
        <span className="flex justify-between gap-2">{row.date}<b>{row.weight!=null?row.weight+' lb ':''}{row.height!=null?row.height+' cm':''}</b></span>
        <span className="break-words">{row.bodyNotes}</span>
      </a>)}</div>
  </section>;
}
