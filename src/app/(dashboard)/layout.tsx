'use client';

import { useState, useSyncExternalStore } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { CalendarSidebarEnhanced as CalendarSidebar } from '@/components/CalendarSidebarEnhanced';
import { useCalendarEvents } from '@/hooks/useCalendarEvents';
import { AvatarWithRing } from '@/components/3d/AvatarWithRing';
import dynamic from 'next/dynamic';
import { MiniAppDashboard } from '@/components/MiniAppDashboard';
const ProactiveChat = dynamic(() => import('@/components/ProactiveChat').then(m=>m.ProactiveChat));
const SettingsMenu = dynamic(() => import('@/components/SettingsMenu').then(m => m.SettingsMenu));
const EarnPanel = dynamic(() => import('@/components/EarnPanel').then(m => m.EarnPanel));
const PremiumPanel = dynamic(() => import('@/components/PremiumPanel').then(m => m.PremiumPanel));
const AppStore = dynamic(() => import('@/components/AppStore').then(m => m.AppStore));
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button } from '@/components/ui/button';
import { useCarouselApps } from '@/hooks/useCarouselApps';
import { format, isSameDay, addDays, addMonths, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, startOfWeek, endOfWeek } from 'date-fns';
import { useAppStore } from '@/lib/store';
import { aspects } from '@/lib/aspects';
import {
  Sparkles,
  Calendar,
  X,
  Settings,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Coins,
  MessageCircle,
  LayoutGrid,
  Store, BookOpen,
} from 'lucide-react';
import { cn } from '@/lib/utils';


// Theme-aware background component
function ThemedBackground({ theme }: { theme: 'dark' | 'light' }) {
  if (theme === 'light') {
    return (
      <>
        {/* Light mode - Elegant warm gradient */}
        <div className="absolute inset-0 bg-gradient-to-br from-violet-100/60 via-background to-pink-50/40" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-violet-200/30 via-transparent to-transparent" />
        
        {/* Soft floating shapes */}
        <div className="absolute top-20 left-20 w-[500px] h-[500px] bg-gradient-to-br from-violet-300/20 to-pink-200/20 rounded-full blur-[100px]" />
        <div className="absolute bottom-10 right-10 w-[400px] h-[400px] bg-gradient-to-tr from-amber-200/15 to-violet-200/20 rounded-full blur-[80px]" />
        <div className="absolute top-1/3 right-1/4 w-[300px] h-[300px] bg-gradient-to-bl from-cyan-200/15 to-violet-100/15 rounded-full blur-[60px]" />
        
        {/* Subtle noise texture overlay */}
        <div className="absolute inset-0 opacity-[0.015] bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIzMDAiIGhlaWdodD0iMzAwIj48ZmlsdGVyIGlkPSJhIiB4PSIwIiB5PSIwIj48ZmVUdXJidWxlbmNlIGJhc2VGcmVxdWVuY3k9Ii43NSIgc3RpdGNoVGlsZXM9InN0aXRjaCIgdHlwZT0iZnJhY3RhbE5vaXNlIi8+PC9maWx0ZXI+PHJlY3Qgd2lkdGg9IjEwMCUiIGhlaWdodD0iMTAwJSIgZmlsdGVyPSJ1cmwoI2EpIi8+PC9zdmc+')]" />
        
        {/* Grid Pattern - Light */}
        <div className="absolute inset-0 bg-[linear-gradient(rgba(139,92,246,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(139,92,246,0.03)_1px,transparent_1px)] bg-[size:60px_60px]" />
      </>
    );
  }

  return (
    <>
      {/* Dark mode - Original design */}
      <div className="absolute inset-0 bg-gradient-to-br from-violet-950/40 via-background to-pink-950/30" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-violet-600/10 via-transparent to-transparent" />
      
      {/* Floating Orbs */}
      <div className="absolute top-20 left-20 w-96 h-96 bg-violet-600/15 rounded-full blur-[128px] hidden lg:block" />
      <div className="absolute bottom-20 right-20 w-80 h-80 bg-pink-600/15 rounded-full blur-[100px] hidden lg:block" style={{ animationDelay: '1s' }} />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-cyan-600/5 rounded-full blur-[150px]" />
      
      {/* Grid Pattern - Dark */}
      <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.015)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.015)_1px,transparent_1px)] bg-[size:80px_80px]" />
    </>
  );
}

function ExpandedCalendarView() {
  const [selectedDate,setDate]=useState(()=>new Date());
  const [view,setView]=useState<'Month'|'Week'|'Day'>('Month');
  const {events,issue}=useCalendarEvents(selectedDate);
  const first=view==='Month'?startOfWeek(startOfMonth(selectedDate)):view==='Week'?startOfWeek(selectedDate):selectedDate;
  const last=view==='Month'?endOfWeek(endOfMonth(selectedDate)):view==='Week'?endOfWeek(selectedDate):selectedDate;
  const step=(n:number)=>setDate(view==='Month'?addMonths(selectedDate,n):addDays(selectedDate,n*(view==='Week'?7:1)));
  return <div className="grid grid-cols-[minmax(0,1fr)_320px] gap-4">
    <section className="min-w-0">
      <div className="flex items-center flex-wrap gap-2 mb-4">
        {(['Month','Week','Day'] as const).map(mode=>
          <Button size="sm" key={mode} variant={mode===view?'default':'outline'} onClick={()=>setView(mode)}>{mode}</Button>)}
        <Button size="icon" aria-label="Previous" onClick={()=>step(-1)}><ChevronLeft/></Button>
        <strong>{format(selectedDate,'MMM yyyy')}</strong>
        <Button size="icon" aria-label="Next" onClick={()=>step(1)}><ChevronRight/></Button>
        <Button variant="outline" onClick={()=>setDate(new Date())}>Today</Button>
      </div>
      {issue && <p role="alert">{issue}</p>}
      <div className={cn('grid gap-1',view==='Day'?'grid-cols-1':'grid-cols-7')}>
        {eachDayOfInterval({start:first,end:last}).map(day=>{
          const rows=events.filter(e=>isSameDay(day,e.date));
          return <button key={day.toISOString()} onClick={()=>setDate(day)}
            className={cn('rounded-xl border p-2 min-h-24 min-w-0 flex flex-col gap-1 text-left text-xs',
              !isSameMonth(day,selectedDate)&&'text-muted-foreground',isSameDay(day,selectedDate)&&'border-primary bg-primary/10')}>
            <strong className={isSameDay(day,new Date())?'underline underline-offset-4 text-primary':''}>{format(day,'EEE d')}</strong>
            {(view==='Month'?rows.slice(0,3):rows).map(row=><span key={row.id} className="w-full truncate" title={row.title}>{row.time} {row.title}</span>)}
            {view==='Month'&&rows.length>3&&<span>+{rows.length-3} more</span>}
            {!rows.length && view==='Day' && <span>No events scheduled</span>}
          </button>;
        })}
      </div>
    </section>
    <aside className="h-[70dvh] min-h-[460px] bg-card border rounded-2xl">
      <CalendarSidebar key={format(selectedDate,'yyyy-MM-dd')} initialDay={selectedDate}/>
    </aside>
  </div>
}

const narrow = () => window.matchMedia('(max-width: 1023px)').matches;
function subscribeWidth(refresh: () => void) {
  const query = window.matchMedia('(max-width: 1023px)');
  query.addEventListener('change', refresh);
  return () => query.removeEventListener('change', refresh);
}
const mobileTabs = [
  ['Home', LayoutGrid], ['Calendar', Calendar], ['Journal', BookOpen],
  ['Chat', MessageCircle], ['More', Settings],
] as const;

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const currentAspect = useAppStore(s => s.currentAspect);
  const setCurrentAspect = useAppStore(s => s.setCurrentAspect);
  const theme = useAppStore(s => s.theme);
  const viewMode = useAppStore(s => s.viewMode);
  const toggleViewMode = useAppStore(s => s.toggleViewMode);
  const [calendarOpen, setCalendarOpen] = useState(true); // Calendar visible by default
  const [calendarExpanded, setCalendarExpanded] = useState(false); // Full-screen calendar dialog
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [earnOpen, setEarnOpen] = useState(false);
  const [premiumOpen, setPremiumOpen] = useState(false);
  const [appStoreOpen, setAppStoreOpen] = useState(false);

  // Use centralized hook for sidebar aspects
  const { getFilteredAspects, loading: prefsLoading } = useCarouselApps();
  const sidebarAspects = prefsLoading 
    ? aspects.filter(a => a.id !== 'settings')
    : getFilteredAspects();

  const mobile = useSyncExternalStore(subscribeWidth, narrow, () => true);
  const [pane, setPane] = useState<string>('Home');
  const [opened,setOpened]=useState<string[]>([]);
  const [plan,setPlan]=useState(0);
  function selectPane(name:string) {
    setPane(name);
    setOpened(previous=>previous.includes(name)?previous:[...previous,name]);
  }
  function planDay(){
    setPlan(n=>n+1);
    if(mobile)selectPane('Calendar');
    else setCalendarOpen(true);
  }
  const params = useParams();
  if (params.aspect) return <main className="h-dvh overflow-hidden bg-background">{children}</main>;

  // Navigate to mini-app page
  const goToMiniApp = (aspectId: string) => {
    setCurrentAspect(aspectId as Parameters<typeof setCurrentAspect>[0]);
    router.push(`/${aspectId}`);
  };

  return (
    <div className="h-dvh w-full overflow-hidden bg-background relative">
      {/* Theme-aware animated background */}
      <ThemedBackground theme={theme} />

      <div className="relative h-full w-full flex">
        {mobile ? (
          <div className="flex flex-col w-full min-w-0 pt-[env(safe-area-inset-top)]">
            <header className="flex justify-between items-center px-4 py-2 border-b border-border">
              <h1 className="font-bold text-lg tracking-tight">{pane === 'Home' ? 'Youmaxing' : pane}</h1>
              <ThemeToggle />
            </header>
            <main className="min-h-0 flex-1 flex flex-col">
              {pane === 'Home' && <>
                <AvatarWithRing compact items={sidebarAspects} loading={prefsLoading} />
                <div className="flex-1 min-h-0 bg-card/60 border-t border-border rounded-t-3xl"><MiniAppDashboard onCalendar={planDay} /></div>
              </>}
              {opened.includes('Calendar') && <div hidden={pane !== 'Calendar'} className="h-full overflow-y-auto">
                <div className="h-full min-h-[620px] mx-auto max-w-lg bg-card/80"><CalendarSidebar key={plan} startTasks={plan>0} /></div>
              </div>}
              {opened.includes('Chat') && <div hidden={pane !== 'Chat'} className="h-full"><ProactiveChat mode="global" /></div>}
              {pane === 'More' && <div className="overflow-auto grid grid-cols-2 gap-3 p-4 [&_button]:rounded-2xl [&_button]:border [&_button]:border-border [&_button]:bg-card [&_button]:py-4">
                <button onClick={() => setSettingsOpen(true)}>Settings</button>
                <button onClick={() => setAppStoreOpen(true)}>App store</button>
                <button onClick={() => setEarnOpen(true)}>Earn</button>
                <button onClick={() => setPremiumOpen(true)}>Premium</button>
                {sidebarAspects.map(({id,name,icon: Icon,color}) =>
                  <button key={id} onClick={() => goToMiniApp(id)}><Icon className="mx-auto mb-1" style={{color}}/>{name}</button>)}
              </div>}
            </main>
            <nav aria-label="Main" className="flex shrink-0 border-t border-border bg-card pb-[env(safe-area-inset-bottom)]">
              {mobileTabs.map(([label, Icon]) => (
                <button key={label} aria-current={pane === label ? 'page' : undefined}
                  className="flex flex-col flex-1 items-center gap-1 py-2.5 text-xs text-muted-foreground aria-[current=page]:text-primary"
                  onClick={() => label === 'Journal' ? window.location.assign('/journal.html?theme=' + theme) : selectPane(label)}>
                  <Icon size={21}/>{label}
                </button>
              ))}
            </nav>
          </div>
        ) : <>
        {/* Left Sidebar - Compact Aspect Navigation */}
        <aside className={cn(
          "w-16 h-full border-r backdrop-blur-xl flex flex-col z-20 transition-all duration-300",
          theme === 'light' 
            ? "bg-white/80 border-violet-200/50 shadow-[4px_0_24px_-4px_rgba(139,92,246,0.1)]"
            : "bg-sidebar/80 border-border/20"
        )}>
          {/* Logo - Opens Premium/Analytics Panel */}
          <div className={cn("p-3 border-b", theme === 'light' ? "border-violet-100" : "border-white/5")}>
            <button 
              onClick={() => setPremiumOpen(true)}
              className="flex items-center justify-center group w-full relative"
            >
              <div className={cn(
                "w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500 to-pink-500 flex items-center justify-center transition-all group-hover:scale-105",
                theme === 'light' 
                  ? "shadow-lg shadow-violet-400/30 group-hover:shadow-violet-400/50"
                  : "shadow-lg shadow-violet-500/25 group-hover:shadow-violet-500/50"
              )}>
                <Sparkles className="h-5 w-5 text-white" />
              </div>
              {/* Tooltip */}
              <span className="absolute left-full ml-2 px-2.5 py-1 bg-popover/90 backdrop-blur-xl text-popover-foreground text-xs rounded-lg opacity-0 group-hover:opacity-100 transition-all whitespace-nowrap z-50 pointer-events-none border border-border shadow-xl">
                Analytics & Premium
              </span>
            </button>
          </div>

          {/* Aspect Icons - Without Settings */}
          <nav className="flex-1 py-4 overflow-y-auto scrollbar-hide">
            <div className="space-y-1 px-2">
              {sidebarAspects.map((aspect) => {
                const Icon = aspect.icon;
                const isActive = currentAspect === aspect.id;
                return (
                  <button
                    key={aspect.id}
                    onClick={() => goToMiniApp(aspect.id)}
                    title={`Open ${aspect.name}`}
                    className={cn(
                      'w-full p-2.5 rounded-xl flex items-center justify-center transition-all duration-300 group relative',
                      isActive
                        ? 'shadow-lg'
                        : theme === 'light'
                          ? 'hover:bg-violet-50 text-slate-400 hover:text-slate-600'
                          : 'hover:bg-white/5 text-white/40 hover:text-white/80'
                    )}
                    style={isActive ? { 
                      backgroundColor: theme === 'light' ? `${aspect.color}18` : `${aspect.color}30`,
                      boxShadow: theme === 'light' 
                        ? `0 4px 16px -4px ${aspect.color}30`
                        : `0 8px 32px -8px ${aspect.color}50`
                    } : undefined}
                  >
                    <Icon 
                      className={cn('h-5 w-5 transition-transform group-hover:scale-110')} 
                      style={isActive ? { color: aspect.color } : undefined}
                    />
                    
                    {/* Active Indicator */}
                    {isActive && (
                      <div 
                        className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-6 rounded-full"
                        style={{ backgroundColor: aspect.color }}
                      />
                    )}
                    
                    {/* Tooltip */}
                    <span className="absolute left-full ml-2 px-2.5 py-1 bg-popover/90 backdrop-blur-xl text-popover-foreground text-xs rounded-lg opacity-0 group-hover:opacity-100 transition-all whitespace-nowrap z-50 pointer-events-none border border-border shadow-xl">
                      {aspect.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Bottom Actions */}
          <div className={cn("p-2 border-t space-y-1", theme === 'light' ? "border-violet-100" : "border-border/20")}>
            {/* Apps Button */}
            <Button
              variant="ghost"
              size="icon"
              className={cn(
                "w-full rounded-xl group relative",
                appStoreOpen
                  ? theme === 'light'
                    ? "bg-pink-100 text-pink-600"
                    : "bg-pink-500/20 text-pink-400"
                  : theme === 'light' 
                    ? "text-slate-400 hover:text-pink-600 hover:bg-pink-50"
                    : "text-muted-foreground hover:text-pink-400 hover:bg-pink-500/10"
              )}
              onClick={() => setAppStoreOpen(true)}
            >
              <Store className="h-5 w-5" />
              {/* Tooltip */}
              <span className="absolute left-full ml-2 px-2.5 py-1 bg-popover/90 backdrop-blur-xl text-popover-foreground text-xs rounded-lg opacity-0 group-hover:opacity-100 transition-all whitespace-nowrap z-50 pointer-events-none border border-border shadow-xl">
                Apps
              </span>
            </Button>
            
            {/* Calendar Button */}
            <Button
              variant="ghost"
              size="icon"
              className={cn(
                "w-full rounded-xl relative",
                calendarOpen
                  ? theme === 'light'
                    ? "bg-violet-100 text-violet-600 shadow-md"
                    : "bg-violet-500/20 text-violet-400 shadow-lg"
                  : theme === 'light' 
                    ? "text-slate-400 hover:text-violet-600 hover:bg-violet-50"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
              )}
              style={calendarOpen ? {
                boxShadow: theme === 'light' 
                  ? '0 4px 16px -4px rgba(139, 92, 246, 0.3)'
                  : '0 8px 32px -8px rgba(139, 92, 246, 0.5)'
              } : undefined}
              onClick={() => setCalendarOpen(!calendarOpen)}
            >
              <Calendar className="h-5 w-5" />
              {/* Active Indicator */}
              {calendarOpen && (
                <div 
                  className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-6 rounded-full bg-violet-500"
                />
              )}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className={cn(
                "w-full rounded-xl group relative",
                earnOpen
                  ? theme === 'light'
                    ? "bg-amber-100 text-amber-600"
                    : "bg-amber-500/20 text-amber-400"
                  : theme === 'light' 
                    ? "text-slate-400 hover:text-amber-600 hover:bg-amber-50"
                    : "text-muted-foreground hover:text-amber-400 hover:bg-amber-500/10"
              )}
              onClick={() => setEarnOpen(true)}
            >
              <Coins className="h-5 w-5" />
              {/* Tooltip */}
              <span className="absolute left-full ml-2 px-2.5 py-1 bg-popover/90 backdrop-blur-xl text-popover-foreground text-xs rounded-lg opacity-0 group-hover:opacity-100 transition-all whitespace-nowrap z-50 pointer-events-none border border-border shadow-xl">
                Earn Points
              </span>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className={cn(
                "w-full rounded-xl",
                theme === 'light' 
                  ? "text-slate-400 hover:text-violet-600 hover:bg-violet-50"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              )}
              onClick={() => setSettingsOpen(true)}
            >
              <Settings className="h-5 w-5" />
            </Button>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col h-full overflow-hidden relative">
          {/* Top Controls - Theme Toggle & View Toggle */}
          <div className="absolute top-4 right-4 z-10 flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => window.location.assign('/journal.html?theme=' + theme)}>
              Journal
            </Button>
            {/* View Mode Toggle */}
            <Button
              variant="outline"
              size="sm"
              onClick={toggleViewMode}
              className={cn(
                "h-9 gap-2 backdrop-blur-sm",
                theme === 'light'
                  ? "bg-white/80 border-violet-200/50 hover:bg-violet-50"
                  : "bg-card/50 border-border/50 hover:bg-muted"
              )}
              title={viewMode === 'chat' ? 'Switch to Dashboard' : 'Switch to Chat'}
            >
              {viewMode === 'chat' ? (
                <>
                  <LayoutGrid className="h-4 w-4" />
                  <span className="text-xs">Dashboard</span>
                </>
              ) : (
                <>
                  <MessageCircle className="h-4 w-4" />
                  <span className="text-xs">Chat</span>
                </>
              )}
            </Button>
            <ThemeToggle />
          </div>

          {/* Top Section - Avatar with Icon Ring (same size in both modes) */}
          <div className="flex-shrink-0">
            <AvatarWithRing items={sidebarAspects} loading={prefsLoading} />
          </div>

          {/* Bottom Section - View Mode Dependent */}
          {viewMode === 'chat' ? (
            /* Chat-First View - Full Width Global Chat */
            <div className="flex-1 p-4 pt-0 overflow-hidden min-h-0">
              <div className={cn(
                "h-full backdrop-blur-sm rounded-3xl border overflow-hidden transition-all duration-300",
                theme === 'light'
                  ? "bg-white/60 border-violet-200/40 shadow-lg shadow-violet-200/20"
                  : "bg-card/20 border-border/20"
              )}>
                <ProactiveChat mode="global" />
              </div>
            </div>
          ) : (
            /* Daily overview */
            <div className="flex-1 flex gap-4 p-4 pt-0 overflow-hidden min-h-0">
              {/* Mini-App Dashboard - Left Side */}
              <div className={cn(
                "flex-1 backdrop-blur-sm rounded-3xl border overflow-hidden transition-all duration-300",
                theme === 'light'
                  ? "bg-white/60 border-violet-200/40 shadow-lg shadow-violet-200/20"
                  : "bg-card/20 border-border/20"
              )}>
                <MiniAppDashboard onCalendar={planDay} />
              </div>
            </div>
          )}
        </div>

        {/* Calendar Sidebar - Always visible on right side (wider) */}
        <aside
          className={cn(
            'h-full flex flex-col backdrop-blur-xl border-l z-20 transition-all duration-500 ease-out flex-shrink-0 overflow-hidden',
            calendarOpen ? 'w-[360px]' : 'w-0',
            theme === 'light'
              ? "bg-white/95 border-violet-200/50 shadow-[-8px_0_32px_-8px_rgba(139,92,246,0.15)]"
              : "bg-card/90 border-border"
          )}
        >
          {calendarOpen && !calendarExpanded && (
            <>
          <div className={cn(
            "p-4 border-b flex items-center justify-between",
            theme === 'light' ? "border-violet-100" : "border-border"
          )}>
            <h2 className="text-lg font-semibold text-card-foreground">Calendar</h2>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className={cn(
                      "h-8 gap-1",
                      theme === 'light'
                        ? "border-violet-200 hover:bg-violet-50"
                        : "border-border hover:bg-muted"
                    )}
                    onClick={() => setCalendarExpanded(true)}
                    title="Expand to Full Page"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                    <span className="text-xs">Expand</span>
                  </Button>
                </div>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto"><div className="h-full min-h-[640px]"><CalendarSidebar key={plan} startTasks={plan>0} /></div></div>
            </>
          )}
        </aside>

        {/* Calendar Toggle Button - Shows when calendar is hidden */}
        {!calendarOpen && (
          <div className="fixed right-0 top-1/2 -translate-y-1/2 z-30">
            <Button
              variant="outline"
              size="icon"
              className={cn(
                "rounded-l-xl rounded-r-none border-r-0 h-12 w-8",
                theme === 'light'
                  ? "bg-white/90 border-violet-200/50 hover:bg-violet-50"
                  : "bg-card/90 border-border hover:bg-muted"
              )}
              onClick={() => setCalendarOpen(true)}
              title="Show Calendar"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
          </div>
        )}

        {/* Full-Screen Calendar - Takes whole page except left sidebar */}
        {calendarExpanded && (
          <div className={cn(
            "fixed inset-0 z-40 flex",
            theme === 'light' ? "bg-white/98" : "bg-background/98"
          )}>
            {/* Left margin to account for sidebar */}
            <div className="w-16 flex-shrink-0" />
            
            {/* Full Calendar Content */}
            <div className="flex-1 flex flex-col h-full overflow-hidden">
              {/* Header */}
              <div className={cn(
                "p-4 border-b flex items-center justify-between flex-shrink-0",
                theme === 'light' ? "border-violet-100 bg-white/80" : "border-border bg-card/80"
              )}>
                <div className="flex items-center gap-3">
                  <h1 className="text-2xl font-bold bg-gradient-to-r from-violet-600 to-pink-600 bg-clip-text text-transparent">
                    Full Calendar
                  </h1>
                  <span className="text-muted-foreground">|</span>
                  <span className="text-muted-foreground">Manage your events, tasks, and objectives</span>
                </div>
                <Button
                  variant="outline"
                  onClick={() => setCalendarExpanded(false)}
                  className={cn(
                    "gap-2",
                    theme === 'light'
                      ? "border-violet-200 hover:bg-violet-50"
                      : "border-border hover:bg-muted"
                  )}
                >
                  <X className="h-4 w-4" />
                  Close
                </Button>
              </div>
              
              {/* Calendar Content - Full width */}
              <div className="flex-1 overflow-auto p-6">
                <div className="max-w-7xl mx-auto">
                  <ExpandedCalendarView />
                </div>
              </div>
            </div>
          </div>
        )}

        </>}
        {/* Settings Menu */}
        {settingsOpen && <SettingsMenu 
          isOpen={settingsOpen} 
          onClose={() => setSettingsOpen(false)} 
        />}

        {/* Earn Panel */}
        {earnOpen && <EarnPanel 
          isOpen={earnOpen} 
          onClose={() => setEarnOpen(false)} 
        />}

        {/* Premium Panel */}
        {premiumOpen && <PremiumPanel 
          isOpen={premiumOpen} 
          onClose={() => setPremiumOpen(false)} 
        />}

        {/* Apps */}
        {appStoreOpen && <AppStore 
          open={appStoreOpen} 
          onOpenChange={setAppStoreOpen}
          onAppSelect={(slug) => {
            // Navigate to the app or handle it
            console.log('App selected:', slug);
          }}
        />}
      </div>
      
      {/* Children (for potential sub-routes) */}
      {children}
    </div>
  );
}
