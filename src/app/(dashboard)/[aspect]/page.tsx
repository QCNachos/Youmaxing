'use client';
import dynamic from 'next/dynamic';

import { parseISO } from 'date-fns';
import { useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAppStore } from '@/lib/store';
import { aspects } from '@/lib/aspects';
const ProactiveChat = dynamic(() => import('@/components/ProactiveChat').then(m=>m.ProactiveChat));
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { 
  ArrowLeft,
  Sparkles,
  Calendar,
  Plus,
  Heart,
  Plane,
  MapPin,
  Clock,
  CheckCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { 
  financeStats,
  savingsGoals,
  recentTransactions,
  friends,
  getFriendsToContact,
} from '@/lib/miniAppData';
import { useTrips, useBucketList, useVisitedPlaces } from '@/hooks/useTravel';
import { FolderBrowser, businessFolders } from '@/components/FolderBrowser';
const TV = dynamic(()=>import('@/components/aspects/Films').then(m=>m.TV));
const Food = dynamic(()=>import('@/components/aspects/Food').then(m=>m.Food));
const Training = dynamic(()=>import('@/components/aspects/Training').then(m=>m.Training));

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

// Load map dynamically (client-side only) to avoid SSR issues
const InteractiveWorldMap = dynamic(
  () => import('@/components/InteractiveWorldMap').then(mod => ({ default: mod.InteractiveWorldMap })),
  { 
    ssr: false,
    loading: () => (
      <div className="w-full aspect-[2/1] rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse flex items-center justify-center">
        <p className="text-sm text-slate-500 dark:text-white/60">Loading map...</p>
      </div>
    )
  }
);
import { AddTripDialog } from '@/components/travel/AddTripDialog';
import { AddBucketListDialog } from '@/components/travel/AddBucketListDialog';
import { AddVisitedPlaceDialog } from '@/components/travel/AddVisitedPlaceDialog';
import { EditTripDialog } from '@/components/travel/EditTripDialog';
import { EditBucketListDialog } from '@/components/travel/EditBucketListDialog';
import { EditVisitedPlaceDialog } from '@/components/travel/EditVisitedPlaceDialog';
import { ConvertBucketToTripDialog } from '@/components/travel/ConvertBucketToTripDialog';
import { Edit } from 'lucide-react';
import type { AspectType } from '@/types/database';
import React from 'react';

// Filter valid aspect IDs
const validAspects = aspects.filter(a => a.id !== 'settings').map(a => a.id);

export default function MiniAppPage() {
  const [chat, setChat] = React.useState(false);
  const params = useParams();
  const router = useRouter();
  const aspectId = params.aspect as string;
  const { setCurrentAspect, theme } = useAppStore();
  
  const [wide,setWide]=React.useState(false);
  useEffect(()=>{
    const query=window.matchMedia('(min-width: 1024px)');
    const sync=()=>setWide(query.matches);
    sync();query.addEventListener('change',sync);
    return ()=>query.removeEventListener('change',sync);
  },[]);
  const aspectConfig = aspects.find(a => a.id === aspectId);
  const Icon = aspectConfig?.icon;
  
  // Redirect if invalid aspect
  useEffect(() => {
    if (!validAspects.includes(aspectId as AspectType)) {
      router.push('/dashboard');
      return;
    }
    setCurrentAspect(aspectId as AspectType);
  }, [aspectId, router, setCurrentAspect]);

  if (!aspectConfig) return null;

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="flex-shrink-0 px-3 lg:px-6 py-3 flex items-center gap-2 lg:gap-4 border-b border-white/5">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => router.push('/dashboard')}
          className={cn(
            "rounded-xl",
            theme === 'light'
              ? "hover:bg-slate-100 text-slate-600"
              : "hover:bg-white/10 text-white/60"
          )}
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div 
          className="w-10 h-10 rounded-2xl flex items-center justify-center"
          style={{ 
            background: `linear-gradient(135deg, ${aspectConfig.color}80, ${aspectConfig.color}40)` 
          }}
        >
          {Icon && <Icon className="h-5 w-5 text-white" />}
        </div>
        <div className="flex-1">
          <h1 className={cn(
            "text-lg font-bold",
            theme === 'light' ? "text-slate-900" : "text-white"
          )}>
            {aspectConfig.name}
          </h1>
          <p className={cn(
            "text-xs",
            theme === 'light' ? "text-slate-500" : "text-white/50"
          )}>
            Mini-App Dashboard
          </p>
        </div>
        <Button className="lg:hidden" onClick={() => setChat(!chat)}>{chat ? 'Overview' : 'Chat'}</Button>
        <Badge
          className="hidden lg:flex text-xs"
          style={{ 
            backgroundColor: `${aspectConfig.color}20`,
            color: aspectConfig.color 
          }}
        >
          <Sparkles className="h-3 w-3 mr-1" />
          Overview
        </Badge>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-0 h-full">
          {/* Left: Dashboard */}
          <div className={cn("min-w-0 p-3 lg:p-6 overflow-auto border-r border-white/5", chat && "hidden lg:block")}>
            <MiniAppContent aspectId={aspectId as AspectType} theme={theme} color={aspectConfig.color} />
          </div>
          
          {/* Right: Chat - Aspect-specific mode */}
          <div className={cn("min-w-0 h-full overflow-hidden", !chat && "hidden lg:block")}>
            {(chat||wide) && <ProactiveChat mode="aspect" />}
          </div>
        </div>
      </div>
    </div>
  );
}

// Aspect-specific dashboard content
function MiniAppContent({ aspectId, theme, color }: { aspectId: AspectType; theme: 'dark' | 'light'; color: string }) {
  // Memoized current date for friends calculation
  const now = useMemo(() => new Date(), []);
  
  const cardBg = theme === 'light' ? 'bg-white/80 border-slate-200/50' : 'bg-white/5 border-white/10';
  const textPrimary = theme === 'light' ? 'text-slate-900' : 'text-white';
  const textSecondary = theme === 'light' ? 'text-slate-500' : 'text-white/50';

  switch (aspectId) {
    case 'training':
      return <Training />;

    case 'food':
      return <Food />;

    case 'finance':
      return (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">Preview · Sample data</p>
          {/* Stats */}
          <div className="grid grid-cols-2 gap-3">
            <Card className={cn("border", cardBg)}>
              <CardContent className="p-4">
                <p className={cn("text-xs mb-1", textSecondary)}>Portfolio</p>
                <p className="text-2xl font-bold" style={{ color }}>${financeStats.portfolioValue.toLocaleString()}</p>
                <p className={financeStats.portfolioChange > 0 ? "text-green-500 text-xs" : "text-red-500 text-xs"}>
                  {financeStats.portfolioChange > 0 ? '+' : ''}{financeStats.portfolioChange}%
                </p>
              </CardContent>
            </Card>
            <Card className={cn("border", cardBg)}>
              <CardContent className="p-4">
                <p className={cn("text-xs mb-1", textSecondary)}>Monthly Budget</p>
                <p className="text-2xl font-bold" style={{ color }}>${financeStats.monthlySpent}</p>
                <p className={cn("text-xs", textSecondary)}>of ${financeStats.monthlyBudget}</p>
              </CardContent>
            </Card>
          </div>

          {/* Savings Goals */}
          <Card className={cn("border", cardBg)}>
            <CardContent className="p-4">
              <h3 className={cn("font-semibold mb-3", textPrimary)}>Savings Goals</h3>
              <div className="space-y-3">
                {savingsGoals.map(goal => (
                  <div key={goal.id}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className={textPrimary}>{goal.name}</span>
                      <span className={textSecondary}>{Math.round((goal.current / goal.target) * 100)}%</span>
                    </div>
                    <Progress value={(goal.current / goal.target) * 100} className="h-2" />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Recent Transactions */}
          <Card className={cn("border", cardBg)}>
            <CardContent className="p-4">
              <h3 className={cn("font-semibold mb-3", textPrimary)}>Recent</h3>
              <div className="space-y-2">
                {recentTransactions.slice(0, 4).map(t => (
                  <div key={t.id} className="flex justify-between text-sm">
                    <span className={textSecondary}>{t.description}</span>
                    <span className={t.amount < 0 ? "text-red-400" : "text-green-400"}>
                      {t.amount < 0 ? '-' : '+'}${Math.abs(t.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      );

    case 'friends':
      const toContact = getFriendsToContact();
      
      return (
        <div className="space-y-4">
          {/* Stats */}
          <div className="grid grid-cols-2 gap-3">
            <Card className={cn("border", cardBg)}>
              <CardContent className="p-4 text-center">
                <p className="text-3xl font-bold" style={{ color }}>{friends.length}</p>
                <p className={cn("text-xs", textSecondary)}>Friends</p>
              </CardContent>
            </Card>
            <Card className={cn("border", cardBg)}>
              <CardContent className="p-4 text-center">
                <p className="text-3xl font-bold" style={{ color }}>{toContact.length}</p>
                <p className={cn("text-xs", textSecondary)}>To Catch Up</p>
              </CardContent>
            </Card>
          </div>

          {/* To Contact */}
          <Card className={cn("border", cardBg)}>
            <CardContent className="p-4">
              <h3 className={cn("font-semibold mb-3", textPrimary)}>Haven&apos;t Talked In A While</h3>
              <div className="space-y-2">
                {toContact.map(f => {
                  const daysAgo = Math.floor((now.getTime() - f.lastContact.getTime()) / (24 * 60 * 60 * 1000));
                  return (
                    <div key={f.id} className="flex items-center justify-between">
                      <span className={textPrimary}>{f.name}</span>
                      <span className={cn("text-xs", textSecondary)}>{daysAgo} days ago</span>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* All Friends */}
          <Card className={cn("border", cardBg)}>
            <CardContent className="p-4">
              <h3 className={cn("font-semibold mb-3", textPrimary)}>All Friends</h3>
              <div className="flex flex-wrap gap-2">
                {friends.map(f => (
                  <Badge key={f.id} variant="outline" className={textSecondary}>{f.name}</Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      );

    case 'travel':
      return <TravelPanel theme={theme} color={color}/>;

    case 'sports':
      return <Training />;
    case 'business':
      return (
        <div className="h-full">
          <Card className={cn("border h-full", cardBg)}>
            <CardContent className="p-3 h-full">
              <FolderBrowser
                folders={businessFolders}
                aspectColor={color}
                title="Business Files"
                onAIQuery={(context) => {
                  // This would trigger the AI chat with the selected context
                  console.log('AI Query with context:', context);
                }}
              />
            </CardContent>
          </Card>
        </div>
      );

    case 'films':
      return <TV />;

    default:
      return (
        <div className="flex flex-col items-center justify-center h-full text-center p-8">
          <div 
            className="w-20 h-20 rounded-3xl flex items-center justify-center mb-4"
            style={{ backgroundColor: `${color}20` }}
          >
            <Sparkles className="h-10 w-10" style={{ color }} />
          </div>
          <h3 className={cn("text-xl font-bold mb-2", textPrimary)}>
            {aspects.find(a => a.id === aspectId)?.name} Dashboard
          </h3>
          <p className={cn("text-sm max-w-xs", textSecondary)}>
            This mini-app is under development.
          </p>
        </div>
      );
  }
}


function TravelPanel({theme,color}:{theme:'dark'|'light';color:string}) {
  const { trips: userTrips, autoConvertCompleted } = useTrips();
  const { items: userBucketList, convertToTrip } = useBucketList();
  const { places: userVisitedPlaces } = useVisitedPlaces();
  
  // Auto-convert completed trips on mount
  React.useEffect(() => {
    autoConvertCompleted();
  }, [autoConvertCompleted]);
  
  // Travel-related state (must be at top level, not inside switch)
  const [showTripDialog, setShowTripDialog] = React.useState(false);
  const [showBucketDialog, setShowBucketDialog] = React.useState(false);
  const [showPlaceDialog, setShowPlaceDialog] = React.useState(false);
  const [editingTrip, setEditingTrip] = React.useState<typeof userTrips[0] | null>(null);
  const [editingBucketItem, setEditingBucketItem] = React.useState<typeof userBucketList[0] | null>(null);
  const [editingPlace, setEditingPlace] = React.useState<typeof userVisitedPlaces[0] | null>(null);
  const [convertingBucketItem, setConvertingBucketItem] = React.useState<typeof userBucketList[0] | null>(null);
  
  const cardBg = theme === 'light' ? 'bg-white/80 border-slate-200/50' : 'bg-white/5 border-white/10';
  const textPrimary = theme === 'light' ? 'text-slate-900' : 'text-white';
  const textSecondary = theme === 'light' ? 'text-slate-500' : 'text-white/50';
      const statusConfig = {
        dream: { label: 'Dream', icon: Heart, color: '#EC4899' },
        planning: { label: 'Planning', icon: Clock, color: '#F59E0B' },
        booked: { label: 'Booked', icon: Calendar, color: '#3B82F6' },
        completed: { label: 'Completed', icon: CheckCircle, color: '#22C55E' },
      };

      // Convert visited places to WorldMap format
      const mapPlaces = userVisitedPlaces.map(place => ({
        id: place.id,
        country: place.country,
        city: place.city || undefined,
        year: place.year,
        emoji: place.emoji || '📍',
        coordinates: { x: place.coordinates_x, y: place.coordinates_y },
        notes: place.notes || undefined,
      }));

      return (
        <>
          {/* Quick Action Buttons */}
          <div className="flex gap-2 mb-4 flex-wrap">
            <Button
              onClick={() => setShowTripDialog(true)}
              className="bg-gradient-to-r from-violet-600 to-pink-600"
              size="sm"
            >
              <Plus className="h-4 w-4 mr-2" />
              New Trip
            </Button>
            <Button
              onClick={() => setShowBucketDialog(true)}
              variant="outline"
              size="sm"
            >
              <Heart className="h-4 w-4 mr-2" />
              Add to Bucket List
            </Button>
            <Button
              onClick={() => setShowPlaceDialog(true)}
              variant="outline"
              size="sm"
            >
              <MapPin className="h-4 w-4 mr-2" />
              Log Visited Place
            </Button>
          </div>

          <Tabs defaultValue="trips" className="w-full">
            <TabsList className="grid w-full grid-cols-3 mb-4">
              <TabsTrigger value="trips">My Trips</TabsTrigger>
              <TabsTrigger value="bucketlist">Bucket List</TabsTrigger>
              <TabsTrigger value="map">World Map</TabsTrigger>
            </TabsList>

          {/* My Trips Tab */}
          <TabsContent value="trips" className="space-y-4">
            <div className="grid grid-cols-2 gap-3 mb-4">
              <Card className={cn("border", cardBg)}>
                <CardContent className="p-3 text-center">
                  <p className="text-2xl font-bold" style={{ color }}>{userTrips.length}</p>
                  <p className={cn("text-xs", textSecondary)}>My Trips</p>
                </CardContent>
              </Card>
              <Card className={cn("border", cardBg)}>
                <CardContent className="p-3 text-center">
                  <p className="text-2xl font-bold" style={{ color }}>{userVisitedPlaces.length}</p>
                  <p className={cn("text-xs", textSecondary)}>Places Visited</p>
                </CardContent>
              </Card>
            </div>

            {userTrips.length === 0 ? (
              <Card className={cn("border", cardBg)}>
                <CardContent className="p-8 text-center">
                  <Plane className={cn("h-12 w-12 mx-auto mb-3", textSecondary)} />
                  <p className={cn("text-sm", textSecondary)}>
                    No trips yet. Start planning your next adventure!
                  </p>
                </CardContent>
              </Card>
            ) : (
              userTrips.map(trip => {
                const config = statusConfig[trip.status as keyof typeof statusConfig] || statusConfig.dream;
                const StatusIcon = config.icon;
                const fundProgress = trip.budget && trip.current_saved 
                  ? Math.round((trip.current_saved / trip.budget) * 100)
                  : 0;
                
                return (
            <Card key={trip.id} className={cn("border", cardBg)}>
                    <div className="h-1" style={{ backgroundColor: config.color }} />
              <CardContent className="p-4">
                      <div className="flex items-start gap-3">
                        <div className="w-12 h-12 rounded-xl flex items-center justify-center text-xl bg-gradient-to-br from-cyan-500/20 to-blue-500/20">
                          ✈️
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                  <h3 className={cn("font-semibold", textPrimary)}>{trip.destination}</h3>
                            <Badge 
                              variant="secondary"
                              style={{ backgroundColor: `${config.color}20`, color: config.color }}
                            >
                              <StatusIcon className="h-3 w-3 mr-1" />
                              {config.label}
                            </Badge>
                </div>
                          {trip.start_date && (
                            <p className={cn("text-sm mb-2", textSecondary)}>
                              {parseISO(trip.start_date).toLocaleDateString()}
                              {trip.end_date && ` - ${parseISO(trip.end_date).toLocaleDateString()}`}
                            </p>
                          )}
                          {trip.budget && trip.current_saved !== null && trip.current_saved !== undefined && (
                <div>
                  <div className="flex justify-between text-sm mb-1">
                    <span className={textSecondary}>Fund Progress</span>
                                <span style={{ color }}>{fundProgress}%</span>
                              </div>
                              <Progress value={fundProgress} className="h-2" />
                            </div>
                          )}
                          <Button
                            onClick={() => setEditingTrip(trip)}
                            size="sm"
                            variant="outline"
                            className="mt-2"
                          >
                            <Edit className="h-4 w-4 mr-2" />
                            Edit
                          </Button>
                  </div>
                </div>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </TabsContent>

          {/* Bucket List Tab */}
          <TabsContent value="bucketlist" className="space-y-4">
            <Card className={cn("border", cardBg)}>
              <CardContent className="p-3 text-center">
                <p className="text-2xl font-bold" style={{ color }}>{userBucketList.length}</p>
                <p className={cn("text-xs", textSecondary)}>Dream Destinations</p>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 gap-3">
              {userBucketList.length === 0 ? (
                <Card className={cn("border", cardBg)}>
                  <CardContent className="p-8 text-center">
                    <Heart className={cn("h-12 w-12 mx-auto mb-3", textSecondary)} />
                    <p className={cn("text-sm", textSecondary)}>
                      No bucket list items yet. Add your dream destinations!
                    </p>
                  </CardContent>
                </Card>
              ) : (
                userBucketList.map((item) => (
                  <Card key={item.id} className={cn("border hover:border-primary/50 transition-colors", cardBg)}>
                    <CardContent className="p-3">
                      <div className="flex items-center gap-3">
                        <span className="text-2xl">{item.emoji}</span>
                        <div className="flex-1">
                          <h4 className={cn("font-medium text-sm", textPrimary)}>
                            {item.destination}
                          </h4>
                          {item.reason && (
                            <p className={cn("text-xs", textSecondary)}>
                              {item.reason}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-col gap-2">
                          <Badge 
                            variant="outline" 
                            className="text-xs"
                            style={{ 
                              borderColor: item.priority === 'high' ? color : undefined,
                              color: item.priority === 'high' ? color : undefined 
                            }}
                          >
                            {item.priority}
                          </Badge>
                          <div className="flex gap-1">
                            <Button
                              onClick={() => setEditingBucketItem(item)}
                              size="sm"
                              variant="outline"
                              className="flex-1"
                            >
                              <Edit className="h-4 w-4 mr-1" />
                              Edit
                            </Button>
                            <Button
                              onClick={() => setConvertingBucketItem(item)}
                              size="sm"
                              variant="default"
                              className="flex-1"
                              style={{ backgroundColor: color }}
                            >
                              <Plane className="h-4 w-4 mr-1" />
                              Trip
                            </Button>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
        </div>
          </TabsContent>

          {/* World Map Tab */}
          <TabsContent value="map" className="space-y-4">
            <InteractiveWorldMap 
              visitedPlaces={mapPlaces}
              trips={userTrips}
              bucketList={userBucketList}
              color={color}
              onAddPlace={() => setShowPlaceDialog(true)}
              onEditPlace={(place) => {
                const fullPlace = userVisitedPlaces.find(p => p.id === place.id);
                if (fullPlace) setEditingPlace(fullPlace);
              }}
            />
          </TabsContent>
        </Tabs>

        {/* Dialogs */}
        <AddTripDialog
          open={showTripDialog}
          onOpenChange={setShowTripDialog}
          onSuccess={() => {}}
        />
        <AddBucketListDialog
          open={showBucketDialog}
          onOpenChange={setShowBucketDialog}
          onSuccess={() => {}}
        />
        <AddVisitedPlaceDialog
          open={showPlaceDialog}
          onOpenChange={setShowPlaceDialog}
          onSuccess={() => {}}
        />
        <EditTripDialog
          open={!!editingTrip}
          onOpenChange={(open) => !open && setEditingTrip(null)}
          trip={editingTrip}
          onSuccess={() => setEditingTrip(null)}
        />
        <EditBucketListDialog
          open={!!editingBucketItem}
          onOpenChange={(open) => !open && setEditingBucketItem(null)}
          item={editingBucketItem}
          onSuccess={() => setEditingBucketItem(null)}
        />
        <EditVisitedPlaceDialog
          open={!!editingPlace}
          onOpenChange={(open) => !open && setEditingPlace(null)}
          place={editingPlace}
          onSuccess={() => setEditingPlace(null)}
        />
        <ConvertBucketToTripDialog
          open={!!convertingBucketItem}
          onOpenChange={(open) => !open && setConvertingBucketItem(null)}
          bucketItem={convertingBucketItem}
          onConvert={convertToTrip}
        />
      </>
      );
}
