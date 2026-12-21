import type { NutritionSchemas } from '@afyattude/api-client';
import { afyattudeColors } from '@afyattude/ui-tokens';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ActionButton, Badge, Card, ScreenContainer, SectionTitle, StatusBanner, TextField } from '../../components/ThemeComponents';
import { useActionMutation } from '../../hooks/useActionMutation';
import { mobileApiClient } from '../../services/mobile-api';
import { useOfflineSync } from '../../services/app-providers';

type Food = NutritionSchemas['FoodItem'];
type SavedMeal = NutritionSchemas['SavedMeal'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function PlanScreen() {
  const { store, isOnline, lastSyncResult } = useOfflineSync();
  const { submit, isSubmitting, message, setMessage } = useActionMutation();
  const [householdName, setHouseholdName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [foodQuery, setFoodQuery] = useState('');
  const [foodResults, setFoodResults] = useState<Food[]>([]);
  const [selectedFood, setSelectedFood] = useState<Food | null>(null);
  const [mealName, setMealName] = useState('');
  const [mealScope, setMealScope] = useState<'personal' | 'family'>('personal');
  const [grams, setGrams] = useState('100');
  const [savedMeals, setSavedMeals] = useState<SavedMeal[]>([]);
  const [scheduleMeal, setScheduleMeal] = useState('');
  const [scheduleSlot, setScheduleSlot] = useState<NutritionSchemas['MealSlotType']>('breakfast');
  const [scheduleName, setScheduleName] = useState('My weekly plan');
  const [selectedDays, setSelectedDays] = useState<number[]>([1, 2, 3, 4, 5, 6, 0]);
  const [householdInvite, setHouseholdInvite] = useState('');
  const [householdId, setHouseholdId] = useState('');

  const loadSavedMeals = useCallback(async () => {
    try {
      const { items } = await mobileApiClient.nutrition.listSavedMeals({ scope: 'all' });
      setSavedMeals(items);
      await store.upsertSavedMeals(items);
      if (!scheduleMeal && items[0]) setScheduleMeal(items[0].id);
    } catch {
      setSavedMeals(await store.listSavedMeals('all'));
    }
  }, [scheduleMeal, store]);

  useEffect(() => {
    loadSavedMeals().catch(() => {});
  }, [loadSavedMeals]);

  useEffect(() => {
    const syncedHousehold = lastSyncResult?.syncedMutations.find(
      (item) => item.actionId === 'household.create' || item.actionId === 'household.join',
    );
    if (!syncedHousehold) return;
    applyHouseholdResponse(syncedHousehold.response, setHouseholdId, setHouseholdInvite);
  }, [lastSyncResult]);

  const searchFoods = async () => {
    if (!foodQuery.trim()) return;
    try {
      const { items } = await mobileApiClient.nutrition.searchFoods({ q: foodQuery.trim(), limit: 12 });
      setFoodResults(items);
      await store.upsertFoods(items);
    } catch {
      setFoodResults(await store.searchFoods(foodQuery));
      setMessage('Showing foods saved on this device.');
    }
  };

  const addHousehold = (action: 'household.create' | 'household.join') => {
    const payload = action === 'household.create' ? { name: householdName.trim() } : { invite_code: inviteCode.trim() };
    if (!Object.values(payload)[0]) {
      setMessage(action === 'household.create' ? 'Enter a household name first.' : 'Enter an invite code first.');
      return;
    }
    return submit(action, payload, (response) => {
      applyHouseholdResponse(response, setHouseholdId, setHouseholdInvite);
    });
  };

  const createSavedMeal = async () => {
    if (!selectedFood || !mealName.trim()) {
      setMessage('Choose a food and enter a saved-meal name.');
      return;
    }
    if (mealScope === 'family' && !householdId) {
      setMessage('Create or join a household before sharing a family meal.');
      return;
    }
    const payload: NutritionSchemas['SavedMealInput'] = {
      name: mealName.trim(),
      scope: mealScope,
      is_favorite: false,
      household_id: mealScope === 'family' ? householdId : null,
      items: [{ food_id: selectedFood.id, grams: Number(grams) || 100 }],
    };
    await submit('saved_meal.create', { ...payload }, loadSavedMeals);
  };

  const saveSchedule = () => {
    const meal = savedMeals.find((item) => item.id === scheduleMeal);
    if (!meal) {
      setMessage('Create or select a saved meal before building your schedule.');
      return;
    }
    if (selectedDays.length === 0) {
      setMessage('Select at least one day for the weekly schedule.');
      return;
    }
    const payload: NutritionSchemas['WeeklyScheduleInput'] = {
      name: scheduleName.trim() || 'My weekly plan',
      auto_rollover: true,
      household_id: householdId || undefined,
      slots: selectedDays.map((day) => ({
        day_of_week: day,
        meal_slot: scheduleSlot,
        saved_meal_id: meal.id,
        portion_multiplier: 1,
      })),
    };
    return submit('weekly_plan.upsert', { ...payload });
  };

  return (
    <ScreenContainer>
      <SectionTitle title="Household & meal planning" subtitle="Save favourite meals and plan the week together." />

      <Card>
        <SectionTitle title="Household" subtitle="Create a shared household or join with an invite code." />
        <TextField label="Household name" value={householdName} onChangeText={setHouseholdName} placeholder="e.g. Our family" />
        <ActionButton actionId="household.create" label="Create household" onPress={() => addHousehold('household.create')} loading={isSubmitting} />
        <TextField label="Invite code" value={inviteCode} onChangeText={setInviteCode} autoCapitalize="characters" />
        <ActionButton actionId="household.join" label="Join household" onPress={() => addHousehold('household.join')} variant="secondary" loading={isSubmitting} />
        {householdInvite ? <Badge label={`Share this invite code: ${householdInvite}`} tone="success" /> : null}
      </Card>

      <Card>
        <SectionTitle title="Saved meals" subtitle="Search the food catalogue and add a reusable meal." />
        <TextField label="Find a food" value={foodQuery} onChangeText={setFoodQuery} placeholder="Try sukuma wiki, beans, avocado…" />
        <ActionButton actionId="food.search" label="Search foods" onPress={searchFoods} variant="secondary" />
        {foodResults.map((food) => (
          <Text key={food.id} onPress={() => setSelectedFood(food)} style={[styles.foodRow, selectedFood?.id === food.id && styles.selectedRow]}>
            {food.name} · {food.kcal_per_100g} kcal / 100g
          </Text>
        ))}
        {selectedFood ? <Badge label={`Selected: ${selectedFood.name}`} tone="success" /> : null}
        <TextField label="Saved-meal name" value={mealName} onChangeText={setMealName} placeholder="e.g. Bean stew bowl" />
        <TextField label={`Amount of ${selectedFood?.name ?? 'selected food'} (g)`} value={grams} onChangeText={setGrams} keyboardType="numeric" />
        <View style={styles.scopeRow}>
          <Text onPress={() => setMealScope('personal')} style={[styles.scopeChip, mealScope === 'personal' && styles.scopeSelected]}>Personal</Text>
          <Text onPress={() => setMealScope('family')} style={[styles.scopeChip, mealScope === 'family' && styles.scopeSelected]}>Shared with household</Text>
        </View>
        <ActionButton actionId="saved_meal.create" label="Save meal" onPress={createSavedMeal} loading={isSubmitting} />
        {savedMeals.map((meal) => (
          <View key={meal.id} style={styles.savedMeal}>
            <Text style={styles.mealName}>{meal.name}</Text>
            <Text style={styles.meta}>{meal.scope} · {Math.round(meal.serving_kcal)} kcal · {Math.round(meal.serving_net_carbs_g)}g net carbs</Text>
          </View>
        ))}
      </Card>

      <Card>
        <SectionTitle title="Weekly schedule" subtitle="Choose the days and meal slot to populate with a saved meal." />
        <TextField label="Schedule name" value={scheduleName} onChangeText={setScheduleName} />
        <View style={styles.scopeRow}>
          {(['breakfast', 'lunch', 'dinner', 'snack_1', 'snack_2'] as const).map((slot) => (
            <Text key={slot} onPress={() => setScheduleSlot(slot)} style={[styles.scopeChip, scheduleSlot === slot && styles.scopeSelected]}>{slot}</Text>
          ))}
        </View>
        <View style={styles.scopeRow}>
          {DAYS.map((day, index) => (
            <Text
              key={day}
              onPress={() => setSelectedDays((current) => current.includes(index) ? current.filter((value) => value !== index) : [...current, index])}
              style={[styles.dayChip, selectedDays.includes(index) && styles.scopeSelected]}
            >{day}</Text>
          ))}
        </View>
        {savedMeals.map((meal) => (
          <Text key={meal.id} onPress={() => setScheduleMeal(meal.id)} style={[styles.foodRow, scheduleMeal === meal.id && styles.selectedRow]}>
            {meal.name}
          </Text>
        ))}
        <ActionButton actionId="weekly_plan.upsert" label="Save weekly schedule" onPress={saveSchedule} loading={isSubmitting} />
      </Card>

      {message ? <StatusBanner title="Plan update" message={message} tone="info" /> : null}
      {!isOnline ? <Text style={styles.meta}>You’re offline. Saved changes wait securely on this device.</Text> : null}
    </ScreenContainer>
  );
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function applyHouseholdResponse(
  response: unknown,
  setId: (id: string) => void,
  setInvite: (inviteCode: string) => void,
) {
  const root = asRecord(response);
  const data = asRecord(root?.data);
  const household = asRecord(data?.household) ?? data;
  const id = household?.id ?? household?.household_id;
  if (typeof id === 'string') setId(id);
  if (typeof household?.invite_code === 'string') setInvite(household.invite_code);
}

const styles = StyleSheet.create({
  foodRow: { padding: 10, borderWidth: 1, borderColor: afyattudeColors.border, borderRadius: 8, color: afyattudeColors.inkPrimary },
  selectedRow: { borderColor: afyattudeColors.primary, backgroundColor: afyattudeColors.primarySoft },
  scopeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  scopeChip: { borderWidth: 1, borderColor: afyattudeColors.borderStrong, color: afyattudeColors.inkPrimary, padding: 8, borderRadius: 20 },
  dayChip: { borderWidth: 1, borderColor: afyattudeColors.borderStrong, color: afyattudeColors.inkPrimary, padding: 8, borderRadius: 20 },
  scopeSelected: { backgroundColor: afyattudeColors.primary, borderColor: afyattudeColors.primary, color: afyattudeColors.onPrimary },
  savedMeal: { paddingVertical: 8, borderTopWidth: 1, borderTopColor: afyattudeColors.border },
  mealName: { color: afyattudeColors.inkPrimary, fontWeight: '700' },
  meta: { color: afyattudeColors.inkSecondary, fontSize: 13 },
});
