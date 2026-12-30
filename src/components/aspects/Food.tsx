/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import { useState, useRef, useEffect } from 'react';
import { AspectLayout, EmptyState } from './AspectLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import { useAppStore } from '@/lib/store';
import { useAuth } from '@/hooks/useAuth';
import { createClient } from '@/lib/supabase/client';
import { 
  Utensils, 
  Coffee,
  Sun,
  Moon,
  Apple,
  Plus,
  Flame,
  Droplets,
  Camera,
  Mic,
  MicOff,
  Sparkles,
  Pill,
  ScanBarcode,
  X,
  Check,
  Loader2,
  Zap,
  Package,
  ShoppingCart,
  ChefHat,
  Search,
} from 'lucide-react';
import type { Meal, FoodAnalysisResult, Supplement, SupplementType } from '@/types/database';
import { format, startOfWeek, endOfWeek, eachDayOfInterval, isSameDay } from 'date-fns';
import { WeightHeightTracker } from '@/components/WeightHeightTracker';
import { useRecipes, type Recipe, type RecipeInsert } from '@/hooks/useRecipes';
import { RecipeCard, AddRecipeDialog, WeeklyMealPlan, GroceryList, InventoryManager } from '@/components/food';

const mealTypeConfig = {
  breakfast: { icon: Coffee, color: '#F59E0B', label: 'Breakfast' },
  lunch: { icon: Sun, color: '#22C55E', label: 'Lunch' },
  dinner: { icon: Moon, color: '#8B5CF6', label: 'Dinner' },
  snack: { icon: Apple, color: '#EC4899', label: 'Snack' },
};

const supplementTypeConfig: Record<SupplementType, { icon: typeof Pill; color: string; label: string }> = {
  protein: { icon: Zap, color: '#EF4444', label: 'Protein' },
  creatine: { icon: Zap, color: '#3B82F6', label: 'Creatine' },
  vitamin: { icon: Pill, color: '#F59E0B', label: 'Vitamin' },
  mineral: { icon: Pill, color: '#6B7280', label: 'Mineral' },
  omega: { icon: Pill, color: '#14B8A6', label: 'Omega' },
  pre_workout: { icon: Zap, color: '#EC4899', label: 'Pre-Workout' },
  amino_acids: { icon: Zap, color: '#8B5CF6', label: 'Aminos' },
  herbal: { icon: Package, color: '#22C55E', label: 'Herbal' },
  other: { icon: Pill, color: '#6B7280', label: 'Other' },
};


type InputMode = 'smart' | 'camera' | 'voice' | 'barcode' | 'manual';
type StatsView = 'today' | 'week';

export function Food() {

  const theme=useAppStore(s=>s.theme);
  const {user}=useAuth();
  const owner=user?.id;
  const [meals,setMeals]=useState<Meal[]>([]);
  const [supplements,setSupplements]=useState<Supplement[]>([]);
  const [saving,setSaving]=useState(false);
  const [issue,setIssue]=useState('');
  const [loadError,setLoadError]=useState('');
  const [supp,setSupp]=useState({name:'',brand:'',type:'other'});
  const [day,setDay]=useState(()=>format(new Date(),'yyyy-MM-dd'));
  useEffect(()=>{
    const tick=()=>setDay(format(new Date(),'yyyy-MM-dd'));
    const timer=window.setInterval(tick,30000);
    return ()=>window.clearInterval(timer);
  },[]);
  useEffect(()=>{
    if(!owner)return;
    const db=createClient();
    let cancelled=false;
    let sequence=0;
    async function load(userId:string){
      const token=++sequence;
      const monday=startOfWeek(new Date(),{weekStartsOn:1}).toISOString();
      const [foods,items]=await Promise.all([
        db.from('meals').select('*').eq('user_id',userId).gte('logged_at',monday).order('logged_at',{ascending:false}),
        db.from('supplements').select('*').eq('user_id',userId).order('name')
      ]);
      if(cancelled || token!==sequence)return;
      setLoadError(foods.error?'Meal history unavailable.':items.error?'Supplement list unavailable.':'');
      if(foods.data)setMeals(foods.data);
      if(items.data)setSupplements(items.data);
    }
    const refresh=()=>load(owner!);
    refresh();window.addEventListener('focus',refresh);
    window.addEventListener('youmaxing:food',refresh);
    return ()=>{cancelled=true;window.removeEventListener('focus',refresh);window.removeEventListener('youmaxing:food',refresh)};
  },[owner,day]);

  async function saveMeal(meal:Meal){
    if(!owner||saving)return;
    setSaving(true);setIssue('');
    try {
      const {error}=await createClient().from('meals').insert({
        user_id:owner,name:meal.name.trim(),type:meal.type,calories:meal.calories,
        protein:meal.protein,carbs:meal.carbs,fat:meal.fat,fiber:meal.fiber,sugar:meal.sugar,
        ai_analyzed:meal.ai_analyzed,ai_confidence:meal.ai_confidence,ingredients:meal.ingredients,
        source:meal.source,notes:meal.notes,logged_at:meal.logged_at
      }).select('id').single();
      if(error)throw error;
      window.dispatchEvent(new Event('youmaxing:food'));
      resetAddMealState();
    }catch{setIssue('Meal not saved. Check the connection and try again.')}
    finally{setSaving(false)}
  }

  async function addSupplement(){
    if(!owner||saving||!supp.name.trim())return;
    setSaving(true);setIssue('');
    try{
      const {error}=await createClient().from('supplements').insert({
        user_id:owner,name:supp.name.trim(),brand:supp.brand.trim()||null,type:supp.type
      }).select('id').single();
      if(error)throw error;
      window.dispatchEvent(new Event('youmaxing:food'));
      setSupp({name:'',brand:'',type:'other'});setIsAddingSupplement(false);
    }catch{setIssue('Supplement not saved. Please retry.')}
    finally{setSaving(false)}
  }

  const [isAddingMeal, setIsAddingMeal] = useState(false);
  const [isAddingSupplement, setIsAddingSupplement] = useState(false);
  const [inputMode, setInputMode] = useState<InputMode>('manual');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<FoodAnalysisResult | null>(null);
  const [smartInput, setSmartInput] = useState('');
  
  // Stats view toggle
  const [statsView, setStatsView] = useState<StatsView>('today');
  
  // Recipes
  const { 
    recipes, 
    loading: recipesLoading, 
    addRecipe, 
    updateRecipe, 
    deleteRecipe, 
    toggleFavorite,
    markAsCooked,
  } = useRecipes();
  const [isAddingRecipe, setIsAddingRecipe] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [recipeSearch, setRecipeSearch] = useState('');
  const [selectedRecipeIds] = useState<string[]>([]);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  
  const [newMeal, setNewMeal] = useState({
    name: '',
    type: 'lunch' as Meal['type'],
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    notes: '',
  });
  const [barcodeInput, setBarcodeInput] = useState('');

  // Calculate today's totals
  const todayMeals = meals.filter(m => isSameDay(new Date(m.logged_at), new Date()));
  const totalCalories = todayMeals.reduce((sum, meal) => sum + (meal.calories || 0), 0);
  const totalProtein = todayMeals.reduce((sum, meal) => sum + (meal.protein || 0), 0);
  const totalCarbs = todayMeals.reduce((sum, meal) => sum + (meal.carbs || 0), 0);
  const totalFat = todayMeals.reduce((sum, meal) => sum + (meal.fat || 0), 0);
  
  // Calculate weekly averages
  const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
  const weekEnd = endOfWeek(new Date(), { weekStartsOn: 1 });
  const weekDays = eachDayOfInterval({ start: weekStart, end: weekEnd });
  const daysWithData = weekDays.filter(day => 
    meals.some(m => isSameDay(new Date(m.logged_at), day))
  ).length;
  
  const weeklyCaloriesAvg = Math.round(
    meals.filter(m => new Date(m.logged_at) >= weekStart && new Date(m.logged_at) <= weekEnd)
      .reduce((sum, meal) => sum + (meal.calories || 0), 0) / Math.max(daysWithData,1)
  );
  const weeklyProteinAvg = Math.round(
    meals.filter(m => new Date(m.logged_at) >= weekStart && new Date(m.logged_at) <= weekEnd)
      .reduce((sum, meal) => sum + (meal.protein || 0), 0) / Math.max(daysWithData,1)
  );
  
  const targetCalories = 2000;
  const targetProtein = 120;
  const targetCarbs = 250;
  const targetFat = 65;

  // Dynamic stats based on view
  const stats = statsView === 'today' ? [
    { label: 'Calories', value: `${totalCalories}` },
    { label: 'Protein', value: `${totalProtein}g` },
    { label: 'Meals', value: todayMeals.length },
    { label: 'Carbs', value: totalCarbs+'g' },
  ] : [
    { label: 'Avg Calories', value: `${weeklyCaloriesAvg}` },
    { label: 'Avg Protein', value: `${weeklyProteinAvg}g` },
    { label: 'Days Logged', value: daysWithData },
    { label: 'Recipes', value: recipes.length },
  ];


  // Barcode lookup
  const lookupBarcode = async () => {
    if (!barcodeInput.trim()) return;
    
    setIsAnalyzing(true);
    try {
      const response = await fetch('/api/food/barcode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ barcode: barcodeInput.trim() }),
      });
      
      const data = await response.json();
      if (data.success && data.result) {
        setAnalysisResult(data.result);
      } else {
        alert(data.message || 'Product not found. Try entering manually.');
        setInputMode('manual');
      }
    } catch (error) {
      console.error('Barcode lookup failed:', error);
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Smart text analysis
  const analyzeSmartInput = async () => {
    if (!smartInput.trim()) return;
    
    setIsAnalyzing(true);
    try {
      const response = await fetch('/api/food/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input_type: 'text',
          text: smartInput,
          meal_type: newMeal.type,
        }),
      });
      
      const data = await response.json();
      if (data.success && data.result) {
        setAnalysisResult(data.result);
      }
    } catch (error) {
      console.error('Analysis failed:', error);
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Image capture and analysis
  const handleImageCapture = async (file: File) => {
    setIsAnalyzing(true);
    try {
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(file);
      });

      const response = await fetch('/api/food/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input_type: 'image',
          image: base64,
          meal_type: newMeal.type,
        }),
      });
      
      const data = await response.json();
      if (data.success && data.result) {
        setAnalysisResult(data.result);
      }
    } catch (error) {
      console.error('Image analysis failed:', error);
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Voice recording
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        audioChunksRef.current.push(event.data);
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        stream.getTracks().forEach(track => track.stop());
        
        setIsAnalyzing(true);
        try {
          const formData = new FormData();
          formData.append('audio', audioBlob, 'recording.webm');
          
          const transcribeResponse = await fetch('/api/food/transcribe', {
            method: 'POST',
            body: formData,
          });
          
          const transcribeData = await transcribeResponse.json();
          if (transcribeData.success && transcribeData.transcript) {
            const analyzeResponse = await fetch('/api/food/analyze', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                input_type: 'voice',
                voice_transcript: transcribeData.transcript,
                meal_type: newMeal.type,
              }),
            });
            
            const analyzeData = await analyzeResponse.json();
            if (analyzeData.success && analyzeData.result) {
              setAnalysisResult(analyzeData.result);
              setSmartInput(transcribeData.transcript);
            }
          }
        } catch (error) {
          console.error('Voice processing failed:', error);
        } finally {
          setIsAnalyzing(false);
        }
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch (error) {
      console.error('Could not start recording:', error);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  // Add meal from analysis
  const addMealFromAnalysis = () => {
    if (!analysisResult) return;

    const meal: Meal = {
      name: analysisResult.foods.map((f: any) => f.name).join(', '),
      type: analysisResult.meal_type_guess || newMeal.type,
      calories: analysisResult.total_calories,
      protein: analysisResult.total_protein,
      carbs: analysisResult.total_carbs,
      fat: analysisResult.total_fat,
      fiber: analysisResult.foods.reduce((sum: number, f: any) => sum + (f.fiber || 0), 0),
      sugar: analysisResult.foods.reduce((sum: number, f: any) => sum + (f.sugar || 0), 0),
      sodium: null,
      serving_size: null,
      image_url: null,
      ai_analyzed: true,
      ai_confidence: analysisResult.confidence,
      ingredients: analysisResult.foods.map((f: any) => ({
        name: f.name,
        quantity: f.quantity,
        unit: f.unit,
        calories: f.calories,
      })),
      source: inputMode === 'camera' ? 'image' : inputMode === 'voice' ? 'voice' : 'manual',
      notes: newMeal.notes || null,
      logged_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    };

    return saveMeal(meal);
  };

  const resetAddMealState = () => {
    setIsAddingMeal(false);
    setAnalysisResult(null);
    setSmartInput('');
    setNewMeal({ name: '', type: 'lunch', calories: 0, protein: 0, carbs: 0, fat: 0, notes: '' });
    setInputMode('manual');
  };

  const addManualMeal = () => {
    const meal: Meal = {
      name: newMeal.name,
      type: newMeal.type,
      calories: newMeal.calories,
      protein: newMeal.protein,
      carbs: newMeal.carbs,
      fat: newMeal.fat,
      fiber: null,
      sugar: null,
      sodium: null,
      serving_size: null,
      image_url: null,
      ai_analyzed: false,
      ai_confidence: null,
      ingredients: [],
      source: 'manual',
      notes: newMeal.notes || null,
      logged_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    };
    return saveMeal(meal);
  };

  // Recipe handlers
  const handleSaveRecipe = async (recipe: RecipeInsert) => {
    if (editingRecipe) {
      await updateRecipe(editingRecipe.id, recipe);
    } else {
      await addRecipe(recipe);
    }
    setEditingRecipe(null);
  };

  const handleEditRecipe = (recipe: Recipe) => {
    setEditingRecipe(recipe);
    setIsAddingRecipe(true);
  };

  const filteredRecipes = recipeSearch
    ? recipes.filter(r => 
        r.name.toLowerCase().includes(recipeSearch.toLowerCase()) ||
        r.tags.some(t => t.toLowerCase().includes(recipeSearch.toLowerCase()))
      )
    : recipes;

  return (
    <AspectLayout
      hideHeader
      aspectId="food"
      stats={stats}
      onAddNew={() => setIsAddingMeal(true)}
      addNewLabel="Log Meal"
    >
      {loadError && <p role="alert">{loadError}</p>}
      {/* Stats View Toggle */}
      <div className="flex justify-end -mt-2 mb-4">
        <div className="inline-flex rounded-lg border p-1">
          <Button
            variant={statsView === 'today' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setStatsView('today')}
            className="text-xs"
          >
            Today
          </Button>
          <Button
            variant={statsView === 'week' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setStatsView('week')}
            className="text-xs"
          >
            This Week
          </Button>
        </div>
      </div>

      <Tabs defaultValue="today" className="w-full">
        <TabsList className="flex w-full justify-start overflow-x-auto">
          <TabsTrigger value="today">Today</TabsTrigger>
          <TabsTrigger value="menu">Weekly Menu</TabsTrigger>
          <TabsTrigger value="recipes">Recipes</TabsTrigger>
          <TabsTrigger value="grocery">Grocery</TabsTrigger>
          <TabsTrigger value="supplements">Supplements</TabsTrigger>
          <TabsTrigger value="body">Body</TabsTrigger>
        </TabsList>

        {/* TODAY TAB */}
        <TabsContent value="today" className="mt-6">
          {/* Calorie Progress */}
          <Card className="mb-6">
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium flex items-center gap-2">
                  <Flame className="h-4 w-4 text-orange-500" />
                  Calories today · example target
                </span>
                <span className="text-sm text-muted-foreground">
                  {totalCalories} / {targetCalories}
                </span>
              </div>
              <Progress value={(totalCalories / targetCalories) * 100} className="h-2" />
            </CardContent>
          </Card>

          {/* Macros + Hydration Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Macros today · example targets</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {[
                  { name: 'Protein', value: totalProtein, target: targetProtein, color: '#EF4444', unit: 'g' },
                  { name: 'Carbs', value: totalCarbs, target: targetCarbs, color: '#F59E0B', unit: 'g' },
                  { name: 'Fat', value: totalFat, target: targetFat, color: '#22C55E', unit: 'g' },
                ].map((macro) => (
                  <div key={macro.name}>
                    <div className="flex justify-between mb-1">
                      <span className="text-xs">{macro.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {macro.value}{macro.unit} / {macro.target}{macro.unit}
                      </span>
                    </div>
                    <Progress value={(macro.value / macro.target) * 100} className="h-1.5" />
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Droplets className="h-4 w-4 text-blue-500" />
                  Hydration
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="mb-3 text-sm text-muted-foreground">Use the journal for your daily water total.</p>
                <Button asChild variant="outline"><a href={'/journal.html?theme='+theme+'#water'}>Log water</a></Button>
              </CardContent>
            </Card>
          </div>

          {/* Smart Input Bar */}
          <Card className="mb-6 border-2 border-dashed border-primary/20 bg-gradient-to-r from-violet-500/5 to-pink-500/5">
            <CardContent className="p-4">
              <div className="flex flex-wrap items-center gap-3">
                <Sparkles className="h-5 w-5 text-violet-500" />
                <span className="text-sm font-medium flex-1">Optional AI tools · provider required</span>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-2"
                    onClick={() => { setInputMode('camera'); setIsAddingMeal(true); }}
                  >
                    <Camera className="h-4 w-4" />
                    Photo
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-2"
                    onClick={() => { setInputMode('voice'); setIsAddingMeal(true); }}
                  >
                    <Mic className="h-4 w-4" />
                    Voice
                  </Button>
                  <Button
                    size="sm"
                    className="gap-2 bg-gradient-to-r from-violet-600 to-pink-600"
                    onClick={() => { setInputMode('smart'); setIsAddingMeal(true); }}
                  >
                    <Plus className="h-4 w-4" />
                    Log
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {todayMeals.length === 0 ? (
            <EmptyState
              icon={Utensils}
              title="No meals logged today"
              description="Start tracking your nutrition by logging your first meal."
              actionLabel="Log Meal"
              onAction={() => setIsAddingMeal(true)}
            />
          ) : (
            <div className="space-y-4">
              {todayMeals.map((meal: any) => {
                const config = mealTypeConfig[meal.type as keyof typeof mealTypeConfig] || mealTypeConfig.snack;
                const Icon = config.icon;
                return (
                  <Card key={meal.id} className="hover:border-primary/50 transition-colors">
                    <CardContent className="p-4">
                      <div className="flex items-center gap-4">
                        <div
                          className="w-12 h-12 rounded-xl flex items-center justify-center relative"
                          style={{ backgroundColor: `${config.color}20` }}
                        >
                          <Icon className="h-6 w-6" style={{ color: config.color }} />
                          {meal.ai_analyzed && (
                            <div className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-violet-500 flex items-center justify-center">
                              <Sparkles className="h-2.5 w-2.5 text-white" />
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className="font-medium truncate">{meal.name}</h4>
                          <div className="flex items-center gap-3 mt-1 flex-wrap">
                            <Badge variant="secondary" style={{ backgroundColor: `${config.color}20`, color: config.color }}>
                              {config.label}
                            </Badge>
                            {meal.calories && (
                              <span className="text-sm text-muted-foreground">
                                {meal.calories} cal
                              </span>
                            )}
                            {meal.protein && (
                              <span className="text-xs text-muted-foreground">
                                P: {meal.protein}g
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="text-sm text-muted-foreground">
                          {format(new Date(meal.logged_at), 'HH:mm')}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* WEEKLY MENU TAB */}
        <TabsContent value="menu" className="mt-6">
          <WeeklyMealPlan recipes={recipes} />
        </TabsContent>

        {/* RECIPES TAB */}
        <TabsContent value="recipes" className="mt-6">
          <div className="flex items-center justify-between mb-4">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search recipes..."
                value={recipeSearch}
                onChange={(e) => setRecipeSearch(e.target.value)}
                className="pl-10"
              />
                      </div>
            <Button onClick={() => { setEditingRecipe(null); setIsAddingRecipe(true); }} className="gap-2">
                        <Plus className="h-4 w-4" />
              Add Recipe
                      </Button>
                    </div>

          {recipesLoading ? (
            <div className="text-center py-12">
              <Loader2 className="h-8 w-8 animate-spin mx-auto text-muted-foreground" />
          </div>
          ) : filteredRecipes.length === 0 ? (
            <EmptyState
              icon={ChefHat}
              title="No recipes yet"
              description="Add your favorite recipes to build meal plans and generate grocery lists."
              actionLabel="Add Recipe"
              onAction={() => setIsAddingRecipe(true)}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredRecipes.map((recipe) => (
                <RecipeCard
                  key={recipe.id}
                  recipe={recipe}
                  onEdit={handleEditRecipe}
                  onDelete={deleteRecipe}
                  onToggleFavorite={toggleFavorite}
                  onMarkCooked={markAsCooked}
                />
              ))}
            </div>
          )}
        </TabsContent>

        {/* GROCERY TAB */}
        <TabsContent value="grocery" className="mt-6">
          <Tabs defaultValue="list" className="w-full">
            <TabsList className="mb-4">
              <TabsTrigger value="list" className="gap-2">
                <ShoppingCart className="h-4 w-4" />
                Grocery List
              </TabsTrigger>
              <TabsTrigger value="inventory" className="gap-2">
                <Package className="h-4 w-4" />
                Inventory
              </TabsTrigger>
            </TabsList>
            
            <TabsContent value="list">
              <GroceryList recipes={recipes} selectedRecipeIds={selectedRecipeIds} />
            </TabsContent>
            
            <TabsContent value="inventory">
              <InventoryManager isPremium={false} />
            </TabsContent>
          </Tabs>
        </TabsContent>

        {/* SUPPLEMENTS TAB */}
        <TabsContent value="supplements" className="mt-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold">My Supplements</h3>
            <Button size="sm" onClick={() => setIsAddingSupplement(true)} className="gap-2">
              <Plus className="h-4 w-4" />
              Add Supplement
            </Button>
          </div>
          
          <div className="space-y-4">
            {supplements.map((supplement: any) => {
              const config = supplementTypeConfig[supplement.type as keyof typeof supplementTypeConfig] || supplementTypeConfig.other;
              const Icon = config.icon;
              return (
                <Card key={supplement.id} className="hover:border-primary/50 transition-colors">
                  <CardContent className="p-4">
                    <div className="flex items-center gap-4">
                      <div
                        className="w-12 h-12 rounded-xl flex items-center justify-center"
                        style={{ backgroundColor: `${config.color}20` }}
                      >
                        <Icon className="h-6 w-6" style={{ color: config.color }} />
                      </div>
                      <div className="flex-1">
                        <h4 className="font-medium">{supplement.name}</h4>
                        <div className="flex items-center gap-2 mt-1">
                          <Badge variant="secondary" style={{ backgroundColor: `${config.color}20`, color: config.color }}>
                            {config.label}
                          </Badge>
                          {supplement.brand && (
                            <span className="text-sm text-muted-foreground">{supplement.brand}</span>
                          )}
                        </div>
                        {supplement.serving_size && (
                          <p className="text-xs text-muted-foreground mt-1">{supplement.serving_size}</p>
                        )}
                      </div>
                      <a className="text-xs underline" href={'/journal.html?theme='+theme+'#habits'}>Daily habits</a>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {supplements.length === 0 && (
            <EmptyState
              icon={Pill}
              title="No supplements tracked"
              description="Save your list here. Track daily intake in Journal habits."
              actionLabel="Add Supplement"
              onAction={() => setIsAddingSupplement(true)}
            />
          )}
        </TabsContent>

        {/* BODY METRICS TAB */}
        <TabsContent value="body" className="mt-6">
          <WeightHeightTracker />
        </TabsContent>
      </Tabs>

      {/* Add Meal Dialog */}
      <Dialog open={isAddingMeal} onOpenChange={(open) => !open && resetAddMealState()}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          {issue && <p role="alert">{issue}</p>}
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-violet-500" />
              Log Meal
            </DialogTitle>
          </DialogHeader>

          {/* Input Mode Selector */}
          <div className="flex overflow-x-auto gap-2 py-4">
            {[
              { mode: 'smart' as InputMode, icon: Sparkles, label: 'Smart' },
              { mode: 'camera' as InputMode, icon: Camera, label: 'Photo' },
              { mode: 'voice' as InputMode, icon: Mic, label: 'Voice' },
              { mode: 'barcode' as InputMode, icon: ScanBarcode, label: 'Scan' },
              { mode: 'manual' as InputMode, icon: Utensils, label: 'Manual' },
            ].map(({ mode, icon: Icon, label }) => (
              <Button
                key={mode}
                variant={inputMode === mode ? 'default' : 'outline'}
                className={`flex flex-col h-auto py-3 ${inputMode === mode ? 'bg-gradient-to-r from-violet-600 to-pink-600' : ''}`}
                onClick={() => setInputMode(mode)}
              >
                <Icon className="h-5 w-5 mb-1" />
                <span className="text-xs">{label}</span>
              </Button>
            ))}
            </div>

          {/* Meal Type Selector */}
            <div className="space-y-2">
              <Label>Meal Type</Label>
              <div className="grid grid-cols-4 gap-2">
                {Object.entries(mealTypeConfig).map(([type, config]) => {
                  const Icon = config.icon;
                  return (
                    <Button
                      key={type}
                      type="button"
                      variant={newMeal.type === type ? 'default' : 'outline'}
                      className="flex flex-col h-auto py-3"
                      style={newMeal.type === type ? { backgroundColor: config.color } : undefined}
                      onClick={() => setNewMeal({ ...newMeal, type: type as Meal['type'] })}
                    >
                      <Icon className="h-5 w-5 mb-1" />
                      <span className="text-xs">{config.label}</span>
                    </Button>
                  );
                })}
              </div>
            </div>

          {/* Smart Input Mode */}
          {inputMode === 'smart' && (
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Describe what you ate</Label>
                <div className="flex gap-2">
                  <Input
                    placeholder="e.g., 2 eggs, avocado toast, coffee with milk..."
                    value={smartInput}
                    onChange={(e) => setSmartInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && analyzeSmartInput()}
                  />
                  <Button 
                    onClick={analyzeSmartInput} 
                    disabled={isAnalyzing || !smartInput.trim()}
                    className="bg-gradient-to-r from-violet-600 to-pink-600"
                  >
                    {isAnalyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Camera Input Mode */}
          {inputMode === 'camera' && (
            <div className="space-y-4 py-4">
              <div 
                className="border-2 border-dashed rounded-xl p-8 text-center cursor-pointer hover:border-primary/50 transition-colors"
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleImageCapture(file);
                  }}
                />
                {isAnalyzing ? (
                  <div className="flex flex-col items-center gap-3">
                    <Loader2 className="h-12 w-12 text-violet-500 animate-spin" />
                    <p className="text-sm text-muted-foreground">Analyzing your meal...</p>
                  </div>
                ) : (
                  <>
                    <Camera className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
                    <p className="font-medium">Take a photo or upload</p>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Voice Input Mode */}
          {inputMode === 'voice' && (
            <div className="space-y-4 py-4">
              <div className="flex flex-col items-center gap-4">
                <button
                  onClick={isRecording ? stopRecording : startRecording}
                  disabled={isAnalyzing}
                  className={`w-24 h-24 rounded-full flex items-center justify-center transition-all ${
                    isRecording 
                      ? 'bg-red-500 animate-pulse' 
                      : 'bg-gradient-to-r from-violet-600 to-pink-600 hover:scale-105'
                  }`}
                >
                  {isAnalyzing ? (
                    <Loader2 className="h-10 w-10 text-white animate-spin" />
                  ) : isRecording ? (
                    <MicOff className="h-10 w-10 text-white" />
                  ) : (
                    <Mic className="h-10 w-10 text-white" />
                  )}
                </button>
                <p className="text-sm text-muted-foreground text-center">
                  {isAnalyzing ? 'Processing...' : isRecording ? 'Listening... tap to stop' : 'Tap to start recording'}
                </p>
              </div>
            </div>
          )}

          {/* Barcode Input Mode */}
          {inputMode === 'barcode' && (
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Enter Barcode</Label>
                <div className="flex gap-2">
                  <Input
                    placeholder="e.g., 5449000000996"
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value.replace(/\D/g, ''))}
                    onKeyDown={(e) => e.key === 'Enter' && lookupBarcode()}
                    maxLength={14}
                  />
                  <Button 
                    onClick={lookupBarcode} 
                    disabled={isAnalyzing || barcodeInput.length < 8}
                  >
                    {isAnalyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanBarcode className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Manual Input Mode */}
          {inputMode === 'manual' && (
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Meal Name</Label>
                <Input
                  placeholder="e.g., Grilled Chicken Salad"
                  value={newMeal.name}
                  onChange={(e) => setNewMeal({ ...newMeal, name: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
                  <Label>Calories</Label>
              <Input
                type="number"
                value={newMeal.calories || ''}
                onChange={(e) => setNewMeal({ ...newMeal, calories: parseInt(e.target.value) || 0 })}
              />
                </div>
                <div className="space-y-2">
                  <Label>Protein (g)</Label>
                  <Input
                    type="number"
                    value={newMeal.protein || ''}
                    onChange={(e) => setNewMeal({ ...newMeal, protein: parseInt(e.target.value) || 0 })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Carbs (g)</Label>
                  <Input
                    type="number"
                    value={newMeal.carbs || ''}
                    onChange={(e) => setNewMeal({ ...newMeal, carbs: parseInt(e.target.value) || 0 })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Fat (g)</Label>
                  <Input
                    type="number"
                    value={newMeal.fat || ''}
                    onChange={(e) => setNewMeal({ ...newMeal, fat: parseInt(e.target.value) || 0 })}
                  />
                </div>
            </div>
            <Button
              className="w-full bg-gradient-to-r from-violet-600 to-pink-600"
                onClick={addManualMeal}
              disabled={saving||!owner||!newMeal.name.trim()}
            >
              <Plus className="h-4 w-4 mr-2" />
              Log Meal
              </Button>
            </div>
          )}

          {/* Analysis Result */}
          {analysisResult && (
            <div className="space-y-4 py-4 border-t">
              <div className="flex items-center justify-between">
                <h4 className="font-medium flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-violet-500" />
                  AI Analysis
                </h4>
                <Badge variant="secondary">
                  {Math.round(analysisResult.confidence * 100)}% confident
                </Badge>
              </div>

              <Card>
                <CardContent className="p-4 space-y-3">
                  {analysisResult.foods.map((food: any, idx: number) => (
                    <div key={idx} className="flex items-center justify-between">
                      <div>
                        <p className="font-medium">{food.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {food.quantity} {food.unit}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-medium">{food.calories} cal</p>
                        <p className="text-xs text-muted-foreground">
                          P: {food.protein}g
                        </p>
                      </div>
                    </div>
                  ))}
                  <div className="border-t pt-3">
                    <div className="flex items-center justify-between font-medium">
                      <span>Total</span>
                      <span>{analysisResult.total_calories} calories</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setAnalysisResult(null)}>
                  <X className="h-4 w-4 mr-2" />
                  Adjust
                </Button>
                <Button className="flex-1 bg-gradient-to-r from-violet-600 to-pink-600" disabled={saving||!owner} onClick={addMealFromAnalysis}>
                  <Check className="h-4 w-4 mr-2" />
                  Log Meal
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Add Supplement Dialog */}
      <Dialog open={isAddingSupplement} onOpenChange={setIsAddingSupplement}>
        <DialogContent className="sm:max-w-md">
          {issue && <p role="alert">{issue}</p>}
          <DialogHeader>
            <DialogTitle>Add Supplement</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Supplement Name</Label>
              <Input value={supp.name} onChange={e=>setSupp({...supp,name:e.target.value})} placeholder="e.g., Whey Protein" />
            </div>
            <div className="space-y-2">
              <Label>Brand (optional)</Label>
              <Input value={supp.brand} onChange={e=>setSupp({...supp,brand:e.target.value})} placeholder="e.g., Optimum Nutrition" />
            </div>
            <div className="space-y-2">
              <Label>Type</Label>
              <div className="grid grid-cols-3 gap-2">
                {Object.entries(supplementTypeConfig).map(([type, config]) => {
                  const Icon = config.icon;
                  return (
                    <Button
                      key={type}
                      type="button"
                      onClick={()=>setSupp({...supp,type})}
                      variant={supp.type===type?'default':'outline'}
                      className="flex flex-col h-auto py-2"
                    >
                      <Icon className="h-4 w-4 mb-1" style={{ color: config.color }} />
                      <span className="text-xs">{config.label}</span>
                    </Button>
                  );
                })}
              </div>
            </div>
            <Button
              className="w-full bg-gradient-to-r from-violet-600 to-pink-600"
              disabled={!owner||saving||!supp.name.trim()} onClick={addSupplement}
            >
              <Plus className="h-4 w-4 mr-2" />
              Add Supplement
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Recipe Dialog */}
      <AddRecipeDialog
        open={isAddingRecipe}
        onOpenChange={(open) => {
          setIsAddingRecipe(open);
          if (!open) setEditingRecipe(null);
        }}
        onSave={handleSaveRecipe}
        editingRecipe={editingRecipe}
      />
    </AspectLayout>
  );
}
