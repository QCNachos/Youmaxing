'use client';

import { useState, useEffect, useRef, useId } from 'react';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/lib/store';
import { aspects } from '@/lib/aspects';
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useCarouselApps } from '@/hooks/useCarouselApps';

// Filter out settings - it's a menu now, not an aspect
const aspectsWithoutSettings = aspects.filter(a => a.id !== 'settings');

import dynamic from 'next/dynamic';
const Character3DScene = dynamic(() => import('./Character3DScene'), { ssr: false });

interface AvatarWithRingProps {
  compact?: boolean;
}

export function AvatarWithRing({ compact = false }: AvatarWithRingProps) {
  const router = useRouter();
  const { currentAspect, setCurrentAspect } = useAppStore();
  const [use3DAvatar, setUse3DAvatar] = useState(false); // Toggle for 3D character
  
  // Use centralized hook for carousel preferences
  const { getFilteredAspects, loading } = useCarouselApps();
  const carouselAspects = loading ? aspectsWithoutSettings : getFilteredAspects();

  // Find current aspect in the filtered carousel apps
  // If current aspect is not in carousel, default to first carousel app
  const isInCarousel = carouselAspects.some((a) => a.id === currentAspect);
  const effectiveAspect = isInCarousel ? currentAspect : carouselAspects[0]?.id || 'training';
  
  const currentAspectConfig = carouselAspects.find((a) => a.id === effectiveAspect) || carouselAspects[0];
  const currentIndex = carouselAspects.findIndex((a) => a.id === effectiveAspect);

  // Custom navigation that only cycles through carousel apps (not all aspects)
  const nextAspect = () => {
    if (carouselAspects.length === 0) return;
    const nextIndex = (currentIndex + 1) % carouselAspects.length;
    setCurrentAspect(carouselAspects[nextIndex].id);
  };

  const prevAspect = () => {
    if (carouselAspects.length === 0) return;
    const prevIndex = (currentIndex - 1 + carouselAspects.length) % carouselAspects.length;
    setCurrentAspect(carouselAspects[prevIndex].id);
  };

  // If current aspect is not in carousel, switch to first carousel app
  useEffect(() => {
    if (!loading && carouselAspects.length > 0 && !isInCarousel) {
      setCurrentAspect(carouselAspects[0].id);
    }
  }, [loading, carouselAspects, isInCarousel, setCurrentAspect]);
  const touch = useRef<[number,number] | null>(null);
  if (!currentAspectConfig) return <p className="text-center p-6">Choose apps in Settings</p>;
  const total = carouselAspects.length;
  const slots = total === 1 ? [0] : total === 2 ? [0,1] : [-1,0,1];
  return (
    <section aria-label="App carousel" className={cn("relative flex shrink-0 justify-center items-center touch-pan-y", compact ? "py-2" : "pt-14 pb-5")}
      onTouchStart={e => {touch.current = [e.touches[0].clientX,e.touches[0].clientY]}}
      onTouchEnd={e => {
        if (!touch.current) return;
        const dx = e.changedTouches[0].clientX - touch.current[0];
        const dy = e.changedTouches[0].clientY - touch.current[1];
        touch.current = null;
        if (Math.abs(dx) > Math.max(40, Math.abs(dy))) dx < 0 ? nextAspect() : prevAspect();
      }}>
      <button className="size-10 grid place-items-center shrink-0" aria-label="Previous app" disabled={total<2} onClick={prevAspect}><ChevronLeft/></button>
      {slots.map(offset => {
        const app = carouselAspects[(Math.max(0,currentIndex)+offset+total)%total];
        const active = offset === 0;
        return <button key={offset} aria-label={(active ? 'Open ' : 'Select ') + app.name}
          onClick={() => active ? router.push('/'+app.id) : setCurrentAspect(app.id)}
          className={cn("min-w-0 flex flex-col items-center justify-end transition-transform hover:scale-105",
            active ? "w-[42%] max-w-52" : "w-[23%] max-w-32 text-muted-foreground")}>
          <span className={cn("block aspect-square max-w-full", active ? compact ? "w-[min(29vw,15dvh)]" : "w-44" : compact ? "w-16" : "w-24")}
            style={{background:'radial-gradient(closest-side,'+app.color+'35, transparent)'}}>
            {active && use3DAvatar ? <Character3DScene aspectColor={app.color}/> : <Buddy app={app}/>}
          </span>
          <span className={cn("flex items-center gap-1 font-semibold",active ? "text-base" : "text-xs")}>
            {app.name}{active && <ExternalLink size={14}/>}
          </span>
        </button>
      })}
      <button className="size-10 grid place-items-center shrink-0" aria-label="Next app" disabled={total<2} onClick={nextAspect}><ChevronRight/></button>
      {!compact && <button className="absolute top-4 left-4 px-3 py-2 border rounded-full text-xs" aria-pressed={use3DAvatar} onClick={()=>setUse3DAvatar(!use3DAvatar)}>3D</button>}
    </section>
  );
}

function Buddy({app:{id, color, icon: Emblem}}: {app: (typeof aspects)[number]}) {
  const paint = useId();
  const suit = 'url(#'+paint+')';
  return <svg viewBox="0 0 120 120" aria-hidden="true" className="size-full" fill={suit} strokeLinejoin="round" strokeLinecap="round">
    <defs><radialGradient id={paint} cx=".34" cy=".23" r=".82">
      <stop stopColor="#fff"/><stop offset=".42" stopColor={color}/><stop offset="1" stopColor={color}/>
    </radialGradient></defs>
    <ellipse cx="60" cy="111" rx="35" ry="5" fill="#060921" opacity=".25"/>
    <path d="M37 84Q15 99 17 79M80 83Q105 95 102 69" fill="none" stroke={color} strokeWidth="12"/>
    <ellipse cx="45" cy="104" rx="12" ry="8"/><ellipse cx="75" cy="104" rx="12" ry="8"/>
    <rect x="34" y="67" width="52" height="37" rx="17" fill={color}/>
    <Emblem x={49} y={78} width={22} height={22} stroke="#15162d" strokeWidth={2.6} fill="none"/>
    <rect x="18" y="21" width="84" height="56" rx="27" stroke={color} strokeWidth="2"/>
    <rect x="26" y="33" width="68" height="37" rx="18" fill="#11152b" stroke="white" strokeOpacity=".5" strokeWidth="2"/>
    <g fill="#f5fcff">
      <rect x="42" y="42" width="7" height="13" rx="4"/><rect x="71" y="42" width="7" height="13" rx="4"/>
      <path d="M55 56q5 7 10 0" stroke="white" strokeWidth="3" fill="none"/>
      <path d="M37 58h6m34 0h6" stroke="#fc92ad" strokeWidth="4"/>
    </g>
    {id==='food' && <g fill="white" stroke="#abd9e0" strokeWidth="2">
      <path d="M39 33V25C19 19 39 1 48 12C52 0 68 0 73 12C91 1 96 24 81 25V33Z"/>
      <path d="M40 26h40M52 25v-7m16 7v-7"/>
      <path d="M102 78V48m-7 0v9q7 10 14 0v-9" strokeWidth="4" stroke="#c8d6ec"/>
    </g>}
    {id==='sports' && <g>
      <path d="M21 40Q32 2 87 23L108 37H54L28 44Z" fill={color}/><path d="M33 30H80L102 36H54Z" fill="#fff"/>
      <circle cx="101" cy="63" r="16" fill="#ff883d"/><path d="M86 63h30m-15-16v32m-10-27q12 11 0 22m20 0q-12-11 0-22" stroke="#512d32" strokeWidth="2" fill="none"/>
    </g>}
    {id==='training' && <g><path d="M25 34Q60 26 95 34" stroke="white" strokeWidth="8" fill="none"/>
      <path d="M82 61h33m-26-9v18m21-18v18" stroke="#8996b6" strokeWidth="8"/></g>}
    {id==='films' && <g stroke="white" strokeWidth="3"><rect x="29" y="38" width="29" height="21" rx="6" fill="#ff375f88"/><rect x="62" y="38" width="29" height="21" rx="6" fill="#23baff88"/></g>}
    {id==='business' && <g fill="#674632"><rect x="85" y="74" width="33" height="24" rx="4"/><path d="M95 74v-6h13v6M86 83h31" fill="none" stroke="#dca567" strokeWidth="3"/></g>}
    {id==='finance' && <g><circle cx="100" cy="60" r="16" fill="#ffdc66" stroke="#eb9a24" strokeWidth="3"/><Emblem x={89} y={49} width={22} height={22} stroke="#855300" fill="none"/></g>}
    {id==='events' && <path d="M36 30L54 3L73 27Z" stroke="#ffcc68" strokeWidth="4"/>}
    {['travel','friends','family'].includes(id) && <Emblem x={82} y={36} width={37} height={37} stroke={color} fill="white" strokeWidth={2}/>}
  </svg>;
}
