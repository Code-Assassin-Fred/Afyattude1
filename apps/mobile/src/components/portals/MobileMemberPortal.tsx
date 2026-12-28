import type { AiSchemas, CoreSchemas, NutritionSchemas } from '@afyattude/api-client';
import {
  computeBmi,
  computeHomaIrFromMmol,
  computeWhtr,
  glucoseMmolToMgDl,
} from '@afyattude/clinical-math';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useActionMutation } from '../../hooks/useActionMutation';
import { useAuthSession, useOfflineSync } from '../../services/app-providers';
import { mobileApiClient } from '../../services/mobile-api';
import {
  ActionButton,
  Badge,
  Card,
  ScreenContainer,
  SectionTitle,
  StatusBanner,
  TextField,
} from '../ThemeComponents';
import type { MobileNavItem } from '../PortalDrawerShell';
import MealLogScreen from '../../app/(tabs)/log';

export const MOBILE_MEMBER_NAV: MobileNavItem[] = [
  { id: 'home', label: 'Home' },
  { id: 'journal', label: 'Daily Journal' },
  { id: 'meals', label: 'Meals' },
  { id: 'goals', label: 'Goals & Check-ins' },
  { id: 'progress', label: 'Progress' },
  { id: 'reports', label: 'Reports' },
  { id: 'triage', label: 'Ask / Triage' },
  { id: 'messages', label: 'Messages' },
  { id: 'settings', label: 'Profile & Settings' },
];

const todayIso = () => new Date().toISOString().slice(0, 10);
const weekStart = () => {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
};

export function MobileMemberPortal({
  section,
  onNavigate,
}: {
  section: string;
  onNavigate?: (sectionId: string) => void;
}) {
  const { user, profile } = useAuthSession();
  const { store } = useOfflineSync();
  const { submit, isSubmitting, message, setMessage } = useActionMutation();

  const [activeFast, setActiveFast] = useState<CoreSchemas['FastingSession'] | null>(null);
  const [planned, setPlanned] = useState<NutritionSchemas['TodayPlannedMealsResponse'] | null>(null);
  const [protocol, setProtocol] = useState<'14:10' | '16:8' | '18:6'>('16:8');
  const [elapsed, setElapsed] = useState('—');

  // Daily journal fields
  const [glucose, setGlucose] = useState('');
  const [movement, setMovement] = useState('');
  const [steps, setSteps] = useState('');
  const [hydration, setHydration] = useState('');
  const [sleep, setSleep] = useState('');
  const [mood, setMood] = useState('');
  const [symptoms, setSymptoms] = useState('');

  // Goals & check-ins
  const [smartGoal, setSmartGoal] = useState('');
  const [smartMeasure, setSmartMeasure] = useState('');
  const [smartGoalsList, setSmartGoalsList] = useState<Array<{ id: string; goal: string; measure: string }>>([]);
  const [prefill, setPrefill] = useState<CoreSchemas['WeeklyCheckinPrefill'] | null>(null);
  const [weight, setWeight] = useState('');
  const [waist, setWaist] = useState('');
  const [wins, setWins] = useState('');
  const [challenges, setChallenges] = useState('');
  const [adjustments, setAdjustments] = useState('');

  // Weekly meal schedule & saved recipes
  const [mealsSectionTab, setMealsSectionTab] = useState<'log' | 'plan'>('log');
  const [goalsSectionTab, setGoalsSectionTab] = useState<'checkin' | 'smart'>('checkin');
  const [progressSectionTab, setProgressSectionTab] = useState<'calculators' | 'charts'>('calculators');
  const [mealCardTab, setMealCardTab] = useState<'weekly' | 'recipes'>('weekly');
  const [weeklySchedule, setWeeklySchedule] = useState<NutritionSchemas['WeeklySchedule'] | null>(null);
  const [scheduleMode, setScheduleMode] = useState<'direct' | 'recipe'>('direct');
  const [scheduleDay, setScheduleDay] = useState('1');
  const [scheduleSlot, setScheduleSlot] = useState<'breakfast' | 'lunch' | 'dinner' | 'snack_1' | 'snack_2'>('breakfast');
  const [scheduleTitle, setScheduleTitle] = useState('');
  const [scheduleGrams, setScheduleGrams] = useState('200');
  const [scheduleRecipeId, setScheduleRecipeId] = useState('');
  const [scheduleMultiplier, setScheduleMultiplier] = useState('1');
  const [scheduleNotes, setScheduleNotes] = useState('');
  const [recipeTitle, setRecipeTitle] = useState('');
  const [recipeGrams, setRecipeGrams] = useState('150');

  // Progress & calculators
  const [charts, setCharts] = useState<CoreSchemas['ProgressChartsResponse'] | null>(null);
  const [calcHeight, setCalcHeight] = useState('170');
  const [calcWeight, setCalcWeight] = useState('75');
  const [calcWaist, setCalcWaist] = useState('88');
  const [calcGlucose, setCalcGlucose] = useState('5.5');
  const [calcInsulin, setCalcInsulin] = useState('10');

  // Triage, messages, reports
  const [triageSymptoms, setTriageSymptoms] = useState('');
  const [triageItems, setTriageItems] = useState<AiSchemas['TriageMemberView'][]>([]);
  const [reports, setReports] = useState<AiSchemas['ProgressReport'][]>([]);
  const [messageText, setMessageText] = useState('');
  const [savedRecipes, setSavedRecipes] = useState<NutritionSchemas['SavedMeal'][]>([]);
  const [reportUrl, setReportUrl] = useState('');

  const refresh = useCallback(async () => {
    try {
      const [fasting, meals, activeWeekly, savedMealsRes, triage, released, chartData, weeklyPrefill] = await Promise.all([
        mobileApiClient.journal.getActiveFasting(),
        mobileApiClient.weeklyPlans.getToday({ date: todayIso() }),
        mobileApiClient.weeklyPlans.getActive(),
        mobileApiClient.nutrition.listSavedMeals({ scope: 'all' }),
        mobileApiClient.triage.listMy(),
        mobileApiClient.reports.listMyReleased(),
        mobileApiClient.journal.getProgressCharts({ days: 30 }),
        mobileApiClient.journal.prefillWeeklyCheckin({ week_number: 1 }),
      ]);
      setActiveFast(fasting.session);
      await store.saveActiveFasting(fasting.session);
      setPlanned(meals);
      setWeeklySchedule(activeWeekly);
      setSavedRecipes(savedMealsRes.items ?? []);
      await store.saveWeeklyScheduleToday(meals);
      setTriageItems(triage.items);
      setReports(released.items.filter((r) => r.review_status === 'approved_released'));
      setCharts(chartData);
      setPrefill(weeklyPrefill);
    } catch {
      const cached = await store.getWeeklyScheduleToday(todayIso());
      setPlanned(cached);
      setActiveFast(await store.getActiveFasting());
    }
  }, [store]);

  useEffect(() => {
    refresh().catch(() => {});
  }, [refresh]);

  useEffect(() => {
    if (!activeFast) {
      setElapsed('—');
      return;
    }
    const update = () => {
      const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(activeFast.started_at)) / 60000));
      setElapsed(`${Math.floor(minutes / 60)}h ${minutes % 60}m`);
    };
    update();
    const interval = setInterval(update, 60_000);
    return () => clearInterval(interval);
  }, [activeFast]);

  const calcResults = useMemo(() => {
    const h = Number(calcHeight);
    const w = Number(calcWeight);
    const wa = Number(calcWaist);
    const g = Number(calcGlucose);
    const ins = Number(calcInsulin);
    return {
      bmi: h > 0 && w > 0 ? computeBmi(w, h) : null,
      whtr: h > 0 && wa > 0 ? computeWhtr(wa, h) : null,
      homaIr: g > 0 && ins > 0 ? computeHomaIrFromMmol(g, ins) : null,
      mgDl: g > 0 ? glucoseMmolToMgDl(g) : null,
    };
  }, [calcHeight, calcWeight, calcWaist, calcGlucose, calcInsulin]);

  const toggleFast = async () => {
    if (activeFast) {
      const ok = await submit('fasting.stop', { ended_at: new Date().toISOString() }, refresh);
      if (ok) {
        setActiveFast(null);
        await store.saveActiveFasting(null);
      }
      return;
    }
    const targetHours = Number(protocol.split(':')[0]);
    const startedAt = new Date().toISOString();
    await submit('fasting.start', { protocol, target_hours: targetHours, started_at: startedAt }, refresh);
  };

  if (section === 'meals') {
    const dayNames: Record<number, string> = {
      1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat', 7: 'Sun',
    };
    const weeklySlots = weeklySchedule?.slots ?? [];
    return (
      <ScreenContainer>
        {message ? <StatusBanner title="Meals" message={message} tone="info" /> : null}
        <View style={styles.underlineTabBar}>
          {[
            { id: 'log' as const, label: 'Log a meal' },
            { id: 'plan' as const, label: 'Weekly plan & recipes' },
          ].map((tabItem) => {
            const active = mealsSectionTab === tabItem.id;
            return (
              <TouchableOpacity
                key={tabItem.id}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setMealsSectionTab(tabItem.id)}
                style={[styles.underlineTab, active && styles.underlineTabActive]}
              >
                <Text style={[styles.underlineTabText, active && styles.underlineTabTextActive]}>
                  {tabItem.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {mealsSectionTab === 'log' ? (
          <MealLogScreen embedded />
        ) : (
        <Card>
          <SectionTitle title="Weekly meal plans & saved recipes" subtitle="Switch between your weekly meal schedule and saved recipes." />
          <View style={styles.row}>
            <ActionButton
              actionId="weekly_plan.upsert"
              label="Weekly meal plans"
              variant={mealCardTab === 'weekly' ? 'primary' : 'secondary'}
              onPress={() => setMealCardTab('weekly')}
            />
            <ActionButton
              actionId="saved_meal.create"
              label={`Saved recipes (${savedRecipes.length})`}
              variant={mealCardTab === 'recipes' ? 'primary' : 'secondary'}
              onPress={() => setMealCardTab('recipes')}
            />
          </View>

          {mealCardTab === 'weekly' ? (
            <>
              <View style={styles.row}>
                <ActionButton
                  actionId="weekly_plan.upsert"
                  label="Write directly"
                  variant={scheduleMode === 'direct' ? 'primary' : 'secondary'}
                  onPress={() => setScheduleMode('direct')}
                />
                <ActionButton
                  actionId="weekly_plan.upsert"
                  label="From saved recipes"
                  variant={scheduleMode === 'recipe' ? 'primary' : 'secondary'}
                  onPress={() => setScheduleMode('recipe')}
                />
              </View>
              <TextField label="Day of week (1=Mon .. 7=Sun)" value={scheduleDay} onChangeText={setScheduleDay} keyboardType="numeric" />
              <View style={styles.row}>
                {(['breakfast', 'lunch', 'dinner', 'snack_1', 'snack_2'] as const).map((slotOption) => (
                  <ActionButton
                    key={slotOption}
                    actionId="weekly_plan.upsert"
                    label={slotOption}
                    variant={scheduleSlot === slotOption ? 'primary' : 'secondary'}
                    onPress={() => setScheduleSlot(slotOption)}
                  />
                ))}
              </View>
              {scheduleMode === 'recipe' ? (
                <>
                  <Text style={styles.body}>Tap a saved recipe to assign:</Text>
                  <View style={styles.row}>
                    {savedRecipes.map((r) => (
                      <ActionButton
                        key={r.id}
                        actionId="weekly_plan.upsert"
                        label={r.name}
                        variant={scheduleRecipeId === r.id ? 'primary' : 'secondary'}
                        onPress={() => setScheduleRecipeId(r.id)}
                      />
                    ))}
                  </View>
                  <TextField label="Servings / multiplier" value={scheduleMultiplier} onChangeText={setScheduleMultiplier} keyboardType="decimal-pad" />
                </>
              ) : (
                <TextField label="Planned meal / recipe title" value={scheduleTitle} onChangeText={setScheduleTitle} placeholder="e.g. Grilled tilapia & greens" />
              )}
              <TextField label="Notes (optional)" value={scheduleNotes} onChangeText={setScheduleNotes} placeholder="e.g. 2 eggs + 1.5 cups sukuma" />
              <ActionButton
                actionId="weekly_plan.upsert"
                label="Add to weekly plan"
                loading={isSubmitting}
                onPress={async () => {
                  const chosen = savedRecipes.find((r) => r.id === scheduleRecipeId);
                  const titleToSave = scheduleMode === 'recipe' ? (chosen?.name ?? 'Saved recipe') : scheduleTitle.trim();
                  if (!titleToSave) return;
                  const ok = await submit(
                    'weekly_plan.upsert',
                    {
                      name: 'My Weekly Meal Plan',
                      slots: [
                        {
                          day_of_week: Math.min(7, Math.max(1, Number(scheduleDay) || 1)),
                          meal_slot: scheduleSlot,
                          saved_meal_id: scheduleMode === 'recipe' ? scheduleRecipeId : null,
                          planned_title: titleToSave,
                          grams: scheduleMode === 'direct' ? Number(scheduleGrams) || 100 : null,
                          portion_multiplier: scheduleMode === 'recipe' ? Number(scheduleMultiplier) || 1 : 1,
                          notes: scheduleNotes.trim() || null,
                        },
                      ],
                    },
                    refresh,
                  );
                  if (ok) {
                    setScheduleTitle('');
                    setScheduleNotes('');
                  }
                }}
              />
              {weeklySlots.length > 0 ? (
                weeklySlots.map((slot, idx) => (
                  <View key={slot.id ?? String(idx)} style={styles.slotRowItem}>
                    <Text style={styles.body}>
                      {dayNames[slot.day_of_week] ?? `Day ${slot.day_of_week}`} · {slot.meal_slot}: {slot.planned_title ?? slot.saved_meal_name ?? slot.food_name ?? 'Meal'}
                    </Text>
                    {slot.id ? (
                      <ActionButton
                        actionId="weekly_plan.upsert"
                        label="Remove"
                        variant="secondary"
                        onPress={async () => {
                          try {
                            await mobileApiClient.weeklyPlans.removeSlot(slot.id!);
                            await refresh();
                          } catch {
                            setMessage('Could not remove weekly slot.');
                          }
                        }}
                      />
                    ) : null}
                  </View>
                ))
              ) : (
                <Text style={styles.body}>No weekly meal slots configured yet.</Text>
              )}
            </>
          ) : (
            <>
              <TextField label="New recipe title" value={recipeTitle} onChangeText={setRecipeTitle} placeholder="e.g. Sukuma & Grilled Tilapia" />
              <ActionButton
                actionId="saved_meal.create"
                label="Save recipe"
                loading={isSubmitting}
                onPress={async () => {
                  if (!recipeTitle.trim()) return;
                  const ok = await submit(
                    'saved_meal.create',
                    { name: recipeTitle.trim(), scope: 'personal', items: [] },
                    refresh,
                  );
                  if (ok) setRecipeTitle('');
                }}
              />
              {savedRecipes.length ? (
                savedRecipes.map((r, idx) => (
                  <View key={r.id ?? String(idx)} style={styles.slotRowItem}>
                    <Text style={styles.body}>
                      {r.name} ({r.serving_net_carbs_g ?? 0}g net carbs · {r.serving_kcal ?? 0} kcal)
                    </Text>
                    <View style={styles.row}>
                      <ActionButton
                        actionId="meal_log.create_manual"
                        label="Log now"
                        onPress={() =>
                          submit(
                            'meal_log.create_manual',
                            {
                              log_date: todayIso(),
                              meal_slot: 'lunch',
                              logging_method: 'saved_meal',
                              saved_meal_id: r.id,
                              title: r.name,
                              items: r.items ?? [],
                            },
                            refresh,
                          )
                        }
                      />
                      <ActionButton
                        actionId="weekly_plan.upsert"
                        label="Add to plan"
                        variant="secondary"
                        onPress={() => {
                          setScheduleMode('recipe');
                          setScheduleRecipeId(r.id);
                          setMealCardTab('weekly');
                        }}
                      />
                    </View>
                  </View>
                ))
              ) : (
                <Text style={styles.body}>No saved recipes yet. Save a recipe above or log a meal below.</Text>
              )}
            </>
          )}
        </Card>
        )}
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      {message ? <StatusBanner title="Update" message={message} tone="info" /> : null}

      {section === 'home' ? (
        <>
          <SectionTitle title="Overview" subtitle="Your daily activity, care progress, and tasks." />
          <Card>
            <SectionTitle title="Progress" subtitle="Daily care overview" />
            <View style={styles.row}>
              <View style={styles.metricBox}>
                <Text style={styles.metricValue}>{charts?.series.length ?? 0}</Text>
                <Text style={styles.metricLabel}>Logged days</Text>
              </View>
              <View style={styles.metricBox}>
                <Text style={styles.metricValue}>
                  {(planned?.slots ?? []).filter((m) => m.status === 'confirmed').length}/{(planned?.slots ?? []).length}
                </Text>
                <Text style={styles.metricLabel}>Planned meals</Text>
              </View>
              <View style={styles.metricBox}>
                <Text style={styles.metricValue}>{activeFast ? activeFast.protocol : 'Idle'}</Text>
                <Text style={styles.metricLabel}>Fasting</Text>
              </View>
            </View>
          </Card>

          <Card elevated>
            <SectionTitle title="Fasting timer" subtitle={activeFast ? `${activeFast.protocol} · Elapsed ${elapsed}` : 'No active fast'} />
            {!activeFast ? (
              <View style={styles.row}>
                {(['14:10', '16:8', '18:6'] as const).map((p) => (
                  <ActionButton
                    key={p}
                    actionId="fasting.start"
                    label={p}
                    variant={protocol === p ? 'primary' : 'secondary'}
                    onPress={() => setProtocol(p)}
                  />
                ))}
              </View>
            ) : null}
            <ActionButton
              actionId={activeFast ? 'fasting.stop' : 'fasting.start'}
              label={activeFast ? 'End fast' : `Start ${protocol} fast`}
              onPress={toggleFast}
              loading={isSubmitting}
            />
          </Card>

          <Card>
            <SectionTitle title="Today's tasks & planned meals" />
            {(planned?.slots ?? []).length === 0 ? (
              <Text style={styles.body}>No planned meals scheduled for today.</Text>
            ) : (
              (planned?.slots ?? []).map((meal) => (
                <View key={meal.weekly_slot_id} style={styles.item}>
                  <Text style={styles.heading}>
                    {meal.meal_slot}: {meal.planned_title ?? 'Planned meal'}
                  </Text>
                  <ActionButton
                    actionId="meal_log.confirm_planned"
                    label={meal.status === 'confirmed' ? 'Confirmed' : 'Confirm meal'}
                    onPress={() => submit('meal_log.confirm_planned', { weekly_slot_id: meal.weekly_slot_id, log_date: todayIso() }, refresh)}
                    loading={isSubmitting}
                  />
                </View>
              ))
            )}
          </Card>

          <Card>
            <SectionTitle title="Risk status" subtitle="Clinician-reviewed metabolic risk band." />
            <Text style={styles.body}>
              Status: {profile?.enrollment_status?.replace(/_/g, ' ') ?? 'approved active'}
            </Text>
          </Card>

          {onNavigate ? (
            <Card>
              <SectionTitle title="Quick actions" subtitle="Jump straight to your daily tools." />
              <View style={styles.row}>
                <ActionButton actionId="meal_log.create_manual" label="Log a meal" onPress={() => onNavigate('meals')} />
                <ActionButton actionId="journal.log_daily" label="Daily journal" variant="secondary" onPress={() => onNavigate('journal')} />
                <ActionButton actionId="checkin.submit_weekly" label="Goals & check-ins" variant="secondary" onPress={() => onNavigate('goals')} />
                <ActionButton actionId="triage.submit_request" label="Ask / Triage" variant="secondary" onPress={() => onNavigate('triage')} />
              </View>
            </Card>
          ) : null}
        </>
      ) : null}

      {section === 'journal' ? (
        <Card>
          <SectionTitle title="Daily Journal" subtitle="Log fasting, blood sugar, movement, hydration, sleep, mood and symptoms." />
          <TextField label="Blood sugar (mmol/L)" value={glucose} onChangeText={setGlucose} keyboardType="decimal-pad" />
          <TextField label="Movement (minutes)" value={movement} onChangeText={setMovement} keyboardType="numeric" />
          <TextField label="Steps" value={steps} onChangeText={setSteps} keyboardType="numeric" />
          <TextField label="Hydration (cups)" value={hydration} onChangeText={setHydration} keyboardType="numeric" />
          <TextField label="Sleep (hours)" value={sleep} onChangeText={setSleep} keyboardType="decimal-pad" />
          <TextField label="Mood" value={mood} onChangeText={setMood} placeholder="Calm, focused, tired..." />
          <TextField label="Symptoms (comma separated)" value={symptoms} onChangeText={setSymptoms} />
          <ActionButton
            actionId="journal.log_daily"
            label="Save daily journal"
            loading={isSubmitting}
            onPress={() =>
              submit('journal.log_daily', {
                log_date: todayIso(),
                fasting_glucose_mmol: glucose ? Number(glucose) : null,
                movement_minutes: Number(movement) || 0,
                steps_count: Number(steps) || 0,
                hydration_cups: Number(hydration) || 0,
                sleep_hours: sleep ? Number(sleep) : null,
                mood_notes: mood || null,
                symptoms_noticed: symptoms.split(',').map((s) => s.trim()).filter(Boolean),
              })
            }
          />
        </Card>
      ) : null}

      {section === 'goals' ? (
        <>
          <View style={styles.underlineTabBar}>
            {[
              { id: 'checkin' as const, label: 'Weekly check-in' },
              { id: 'smart' as const, label: 'SMART goals' },
            ].map((tabItem) => {
              const active = goalsSectionTab === tabItem.id;
              return (
                <TouchableOpacity
                  key={tabItem.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => setGoalsSectionTab(tabItem.id)}
                  style={[styles.underlineTab, active && styles.underlineTabActive]}
                >
                  <Text style={[styles.underlineTabText, active && styles.underlineTabTextActive]}>
                    {tabItem.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {goalsSectionTab === 'smart' ? (
          <Card>
            <SectionTitle title="Weekly SMART goals" subtitle="Set Specific, Measurable targets for this week." />
            <TextField label="Specific goal" value={smartGoal} onChangeText={setSmartGoal} placeholder="e.g. Walk 30 min after dinner" />
            <TextField label="Measurable target" value={smartMeasure} onChangeText={setSmartMeasure} placeholder="e.g. 5 days/week" />
            <ActionButton
              actionId="checkin.submit_weekly"
              label="Add SMART goal"
              onPress={() => {
                if (!smartGoal.trim()) return;
                setSmartGoalsList((prev) => [...prev, { id: String(Date.now()), goal: smartGoal.trim(), measure: smartMeasure.trim() || 'Daily' }]);
                setSmartGoal('');
                setSmartMeasure('');
              }}
            />
            {smartGoalsList.map((g) => (
              <View key={g.id} style={styles.item}>
                <Text style={styles.heading}>{g.goal}</Text>
                <Text style={styles.body}>{g.measure}</Text>
              </View>
            ))}
          </Card>
          ) : (
          <Card>
            <SectionTitle title={`Week ${prefill?.week_number ?? 1} check-in`} />
            <TextField label="Weight (kg)" value={weight} onChangeText={setWeight} keyboardType="decimal-pad" />
            <TextField label="Waist (cm)" value={waist} onChangeText={setWaist} keyboardType="decimal-pad" />
            <TextField label="Wins" value={wins} onChangeText={setWins} multiline />
            <TextField label="Challenges" value={challenges} onChangeText={setChallenges} multiline />
            <TextField label="Next week adjustments" value={adjustments} onChangeText={setAdjustments} multiline />
            <ActionButton
              actionId="checkin.submit_weekly"
              label="Submit weekly check-in"
              loading={isSubmitting}
              onPress={() =>
                submit('checkin.submit_weekly', {
                  week_number: prefill?.week_number ?? 1,
                  week_start_date: prefill?.week_start_date ?? weekStart(),
                  confirmed_weight_kg: weight ? Number(weight) : null,
                  confirmed_waist_cm: waist ? Number(waist) : null,
                  wins: wins || null,
                  challenges: challenges || null,
                  next_week_adjustments: adjustments || null,
                })
              }
            />
          </Card>
          )}
        </>
      ) : null}

      {section === 'progress' ? (
        <>
          <View style={styles.underlineTabBar}>
            {[
              { id: 'calculators' as const, label: 'Health calculators' },
              { id: 'charts' as const, label: 'Progress charts' },
            ].map((tabItem) => {
              const active = progressSectionTab === tabItem.id;
              return (
                <TouchableOpacity
                  key={tabItem.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => setProgressSectionTab(tabItem.id)}
                  style={[styles.underlineTab, active && styles.underlineTabActive]}
                >
                  <Text style={[styles.underlineTabText, active && styles.underlineTabTextActive]}>
                    {tabItem.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {progressSectionTab === 'calculators' ? (
          <Card>
            <SectionTitle title="Health calculators" subtitle="Deterministic BMI, WHtR, HOMA-IR & glucose conversions." />
            <TextField label="Height (cm)" value={calcHeight} onChangeText={setCalcHeight} keyboardType="decimal-pad" />
            <TextField label="Weight (kg)" value={calcWeight} onChangeText={setCalcWeight} keyboardType="decimal-pad" />
            <TextField label="Waist (cm)" value={calcWaist} onChangeText={setCalcWaist} keyboardType="decimal-pad" />
            <TextField label="Glucose (mmol/L)" value={calcGlucose} onChangeText={setCalcGlucose} keyboardType="decimal-pad" />
            <TextField label="Insulin (µIU/mL)" value={calcInsulin} onChangeText={setCalcInsulin} keyboardType="decimal-pad" />
            <View style={styles.row}>
              <Badge label={`BMI: ${calcResults.bmi ?? '—'}`} />
              <Badge label={`WHtR: ${calcResults.whtr ?? '—'}`} />
              <Badge label={`HOMA-IR: ${calcResults.homaIr ?? '—'}`} />
              <Badge label={`mg/dL: ${calcResults.mgDl ?? '—'}`} />
            </View>
          </Card>
          ) : (
          <Card>
            <SectionTitle title="Progress charts" />
            <Text style={styles.body}>Recorded series points: {charts?.series.length ?? 0}</Text>
            {charts?.series.slice(-5).map((pt, i) => (
              <Text key={String(i)} style={styles.body}>
                {pt.date}: Glucose {pt.fasting_glucose_mmol ?? '—'} · Net carbs {pt.net_carbs_g ?? '—'}g
              </Text>
            ))}
          </Card>
          )}
        </>
      ) : null}

      {section === 'reports' ? (
        <Card>
          <SectionTitle title="Approved weekly & monthly reports" subtitle="Only clinician-released reports appear here." />
          {reports.length === 0 ? <Text style={styles.body}>No released reports yet.</Text> : null}
          {reports.map((r) => (
            <View key={r.id} style={styles.item}>
              <Text style={styles.heading}>
                {r.report_period} · {r.period_start} – {r.period_end}
              </Text>
              {r.final_narrative ? <Text style={styles.body}>{r.final_narrative}</Text> : null}
              <ActionButton
                actionId="report.export_pdf"
                label="Export PDF"
                variant="secondary"
                onPress={() =>
                  submit('report.export_pdf', { report_id: r.id }, (res) => {
                    const url = (res as { data?: { report?: { download_url?: string } } })?.data?.report?.download_url;
                    if (url) setReportUrl(url);
                  })
                }
              />
            </View>
          ))}
          {reportUrl ? (
            <Text accessibilityRole="link" onPress={() => Linking.openURL(reportUrl)} style={styles.link}>
              Open released report PDF
            </Text>
          ) : null}
        </Card>
      ) : null}

      {section === 'triage' ? (
        <Card>
          <SectionTitle title="Ask / Triage" subtitle="Describe symptoms and see clinician-approved responses." />
          <TextField label="What are you experiencing?" value={triageSymptoms} onChangeText={setTriageSymptoms} multiline />
          <ActionButton
            actionId="triage.submit_request"
            label="Send to clinician"
            loading={isSubmitting}
            onPress={async () => {
              if (!triageSymptoms.trim()) return;
              const ok = await submit('triage.submit_request', { symptoms_text: triageSymptoms.trim() }, refresh);
              if (ok) setTriageSymptoms('');
            }}
          />
          {triageItems.map((item) => (
            <View key={item.id} style={styles.item}>
              <Badge label={item.clinician_status.replace(/_/g, ' ')} tone={item.is_urgent_red_flag ? 'danger' : 'info'} />
              <Text style={styles.body}>{item.symptoms_text}</Text>
              <Text style={styles.body}>
                {item.clinician_status === 'confirmed' || item.clinician_status === 'edited_confirmed'
                  ? item.final_member_response
                  : 'Awaiting clinician review. AI drafts are never shown here.'}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}

      {section === 'messages' ? (
        <Card>
          <SectionTitle title="Messages" subtitle="Chat directly with your clinician." />
          <TextField label="Message your clinician" value={messageText} onChangeText={setMessageText} multiline />
          <ActionButton
            actionId="triage.submit_request"
            label="Send message"
            loading={isSubmitting}
            onPress={async () => {
              if (!messageText.trim()) return;
              const ok = await submit('triage.submit_request', { symptoms_text: messageText.trim() }, refresh);
              if (ok) setMessageText('');
            }}
          />
          {triageItems
            .filter((i) => i.clinician_status === 'confirmed' || i.clinician_status === 'edited_confirmed')
            .map((m) => (
              <View key={m.id} style={styles.item}>
                <Badge label="Clinician verified" tone="success" />
                <Text style={styles.body}>{m.symptoms_text}</Text>
                <Text style={styles.heading}>Clinician: {m.final_member_response}</Text>
              </View>
            ))}
        </Card>
      ) : null}

      {section === 'settings' ? (
        <>
          <Card>
            <SectionTitle title="Profile & health baseline" />
            <Text style={styles.body}>Name: {user?.full_name ?? 'Member'}</Text>
            <Text style={styles.body}>Email: {user?.email ?? '—'}</Text>
          </Card>
          <Card>
            <SectionTitle title="Password, data export & account deletion" />
            {user?.email ? (
              <ActionButton
                actionId="auth.request_password_reset"
                label="Send password reset email"
                variant="secondary"
                onPress={() => submit('auth.request_password_reset', { email: user.email })}
              />
            ) : null}
            <ActionButton
              actionId="privacy.export_my_data"
              label="Request data export"
              onPress={() => submit('privacy.export_my_data', {})}
              loading={isSubmitting}
            />
            <ActionButton
              actionId="privacy.request_account_deletion"
              label="Request account deletion"
              variant="danger"
              loading={isSubmitting}
              onPress={() =>
                Alert.alert('Request account deletion?', 'This starts the verified deletion workflow.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Request deletion', style: 'destructive', onPress: () => submit('privacy.request_account_deletion', { immediate_anonymize: false }) },
                ])
              }
            />
          </Card>
        </>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  underlineTabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#D2D6D4',
    gap: 16,
    marginBottom: 4,
  },
  underlineTab: {
    paddingVertical: 10,
    borderBottomWidth: 2,
    borderBottomColor: '#F4F5F4',
  },
  underlineTabActive: {
    borderBottomColor: '#144D36',
  },
  underlineTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#47544D',
  },
  underlineTabTextActive: {
    color: '#144D36',
    fontWeight: '700',
  },
  slotRowItem: { gap: 6, paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#E1E5E3' },
  metricBox: {
    flex: 1,
    minWidth: 90,
    borderWidth: 1,
    borderColor: '#D2D6D4',
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
    padding: 10,
  },
  metricValue: { color: '#144D36', fontSize: 18, fontWeight: '700' },
  metricLabel: { color: '#47544D', fontSize: 11, fontWeight: '600', marginTop: 2 },
  body: { color: '#3F5149', fontSize: 14, lineHeight: 20 },
  heading: { color: '#18372C', fontWeight: '700', fontSize: 14 },
  item: { gap: 6, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#D5DED8' },
  link: { color: '#144D36', fontWeight: '700', textDecorationLine: 'underline', paddingVertical: 8 },
});
