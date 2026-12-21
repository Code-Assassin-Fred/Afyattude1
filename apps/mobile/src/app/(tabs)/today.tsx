import type { CoreSchemas, NutritionSchemas } from '@afyattude/api-client';
import { ActionButton, Badge, Card, ScreenContainer, SectionTitle, StatusBanner, TextField } from '../../components/ThemeComponents';
import { useActionMutation } from '../../hooks/useActionMutation';
import { mobileApiClient } from '../../services/mobile-api';
import { afyattudeColors } from '@afyattude/ui-tokens';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useOfflineSync } from '../../services/app-providers';

const today = () => new Date().toISOString().slice(0, 10);
export default function TodayScreen() {
  const { store, syncNow, isOnline, pendingCount, isSyncing } = useOfflineSync();
  const { submit, isSubmitting, message, setMessage } = useActionMutation();
  const [activeFast, setActiveFast] = useState<CoreSchemas['FastingSession'] | null>(null);
  const [planned, setPlanned] = useState<NutritionSchemas['TodayPlannedMealsResponse'] | null>(null);
  const [savedMeals, setSavedMeals] = useState<NutritionSchemas['SavedMeal'][]>([]);
  const [selectedSwap, setSelectedSwap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [protocol, setProtocol] = useState<'14:10' | '16:8' | '18:6'>('16:8');
  const [steps, setSteps] = useState('');
  const [movement, setMovement] = useState('');
  const [hydration, setHydration] = useState('');
  const [sleep, setSleep] = useState('');
  const [energy, setEnergy] = useState('');
  const [stress, setStress] = useState('');
  const [elapsed, setElapsed] = useState('—');

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [fasting, meals, saved] = await Promise.all([
        mobileApiClient.journal.getActiveFasting(),
        mobileApiClient.weeklyPlans.getToday({ date: today() }),
        mobileApiClient.nutrition.listSavedMeals({ scope: 'all' }),
      ]);
      setActiveFast(fasting.session);
      await store.saveActiveFasting(fasting.session);
      setPlanned(meals);
      setSavedMeals(saved.items);
      await store.saveWeeklyScheduleToday(meals);
    } catch {
      const cached = await store.getWeeklyScheduleToday(today());
      setPlanned(cached);
      setActiveFast(await store.getActiveFasting());
      setMessage(cached ? 'Showing your saved plan while offline.' : 'Connect to load today’s plan.');
    } finally {
      setLoading(false);
    }
  }, [setMessage, store]);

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

  const defaultSwapMeal = useMemo(() => savedMeals[0]?.id ?? '', [savedMeals]);

  const saveFast = async () => {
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
    const ok = await submit(
      'fasting.start',
      { protocol, target_hours: targetHours, started_at: startedAt },
      refresh,
    );
    if (ok) {
      const session: CoreSchemas['FastingSession'] = {
        id: `local-${Date.now()}`,
        member_id: '',
        protocol,
        target_hours: targetHours,
        started_at: startedAt,
        status: 'active',
      };
      setActiveFast(session);
      await store.saveActiveFasting(session);
    }
  };

  const saveDailyLog = () => {
    const payload: CoreSchemas['DailyLogInput'] = {
      movement_minutes: Number(movement) || 0,
      steps_count: Number(steps) || 0,
      hydration_cups: Number(hydration) || 0,
      sleep_hours: sleep ? Number(sleep) : null,
      energy_level: energy ? Number(energy) : null,
      stress_level: stress ? Number(stress) : null,
    };
    return submit('journal.log_daily', { log_date: today(), ...payload });
  };

  const confirmMeal = async (slotId: string) => {
    const ok = await submit(
      'meal_log.confirm_planned',
      { weekly_slot_id: slotId, log_date: today(), portion_multiplier: 1 },
      refresh,
    );
    if (ok && planned) {
      const updated = {
        ...planned,
        slots: planned.slots.map((slot) =>
          slot.weekly_slot_id === slotId ? { ...slot, status: 'confirmed' as const } : slot,
        ),
      };
      setPlanned(updated);
      await store.saveWeeklyScheduleToday(updated);
    }
  };

  const swapMeal = async (slotId: string, title: string) => {
    const mealId = selectedSwap[slotId] || defaultSwapMeal;
    const selected = savedMeals.find((meal) => meal.id === mealId);
    if (!selected) {
      setMessage('Add a saved meal on the Plan tab before swapping.');
      return;
    }
    const slot = planned?.slots.find((item) => item.weekly_slot_id === slotId);
    const ok = await submit(
      'meal_log.swap_planned',
      {
        weekly_slot_id: slotId,
        log_date: today(),
        saved_meal_id: selected.id,
        title: selected.name || title,
        update_weekly_schedule: false,
        items: selected.items,
      },
      refresh,
    );
    if (ok && planned && slot) {
      const updated = {
        ...planned,
        slots: planned.slots.map((item) =>
          item.weekly_slot_id === slotId ? { ...item, status: 'swapped' as const } : item,
        ),
      };
      setPlanned(updated);
      await store.saveWeeklyScheduleToday(updated);
    }
  };

  return (
    <ScreenContainer>
      <SectionTitle title="Your day, at a glance" subtitle={new Date().toLocaleDateString()} />

      <Card elevated>
        <SectionTitle title="Fasting timer" subtitle="Your timer continues on this device, even offline." />
        <Text style={styles.timer}>{elapsed}</Text>
        {activeFast ? (
          <>
            <Badge label={`${activeFast.protocol} • target ${activeFast.target_hours}h`} tone="success" />
            <ActionButton actionId="fasting.stop" label="End fast" onPress={saveFast} loading={isSubmitting} />
          </>
        ) : (
          <>
            <View style={styles.choiceRow}>
              {(['14:10', '16:8', '18:6'] as const).map((value) => (
                <Text key={value} onPress={() => setProtocol(value)} style={[styles.choice, protocol === value && styles.choiceSelected]}>
                  {value}
                </Text>
              ))}
            </View>
            <ActionButton actionId="fasting.start" label={`Start ${protocol} fast`} onPress={saveFast} loading={isSubmitting} />
          </>
        )}
      </Card>

      <Card>
        <SectionTitle title="Today’s planned meals" subtitle="Confirm a meal or swap it for a saved favourite." />
        {loading ? <ActivityIndicator color={afyattudeColors.primary} /> : null}
        {!loading && (!planned || planned.slots.length === 0) ? (
          <Text style={styles.body}>No meals are planned yet. Build a weekly schedule on the Plan tab.</Text>
        ) : null}
        {planned?.slots.map((slot) => {
          const label = slot.planned_title ?? slot.saved_meal?.name ?? slot.meal_slot;
          return (
            <View key={slot.weekly_slot_id} style={styles.mealRow}>
              <View style={styles.mealMeta}>
                <Text style={styles.mealTitle}>{slot.meal_slot.toUpperCase()} · {label}</Text>
                <Text style={styles.body}>{slot.status === 'unconfirmed' ? 'Not logged yet' : `Logged: ${slot.status}`}</Text>
              </View>
              {slot.status === 'unconfirmed' ? (
                <>
                  <ActionButton actionId="meal_log.confirm_planned" label="Confirm" onPress={() => confirmMeal(slot.weekly_slot_id)} loading={isSubmitting} />
                  {savedMeals.length > 0 ? (
                    <>
                      <Text style={styles.body}>Swap to:</Text>
                      <View style={styles.choiceRow}>
                        {savedMeals.slice(0, 3).map((meal) => (
                          <Text
                            key={meal.id}
                            onPress={() => setSelectedSwap((prev) => ({ ...prev, [slot.weekly_slot_id]: meal.id }))}
                            style={[styles.choice, (selectedSwap[slot.weekly_slot_id] || defaultSwapMeal) === meal.id && styles.choiceSelected]}
                          >
                            {meal.name}
                          </Text>
                        ))}
                      </View>
                      <ActionButton actionId="meal_log.swap_planned" label="Swap meal" onPress={() => swapMeal(slot.weekly_slot_id, label)} variant="secondary" loading={isSubmitting} />
                    </>
                  ) : null}
                </>
              ) : null}
            </View>
          );
        })}
      </Card>

      <Card>
        <SectionTitle title="Daily check-in" subtitle="A quick snapshot of movement, hydration, sleep and how you feel." />
        <TextField label="Steps" value={steps} onChangeText={setSteps} keyboardType="numeric" />
        <TextField label="Movement minutes" value={movement} onChangeText={setMovement} keyboardType="numeric" />
        <TextField label="Hydration (cups)" value={hydration} onChangeText={setHydration} keyboardType="numeric" />
        <TextField label="Sleep hours" value={sleep} onChangeText={setSleep} keyboardType="decimal-pad" />
        <TextField label="Energy (1–5)" value={energy} onChangeText={setEnergy} keyboardType="numeric" />
        <TextField label="Stress (1–5)" value={stress} onChangeText={setStress} keyboardType="numeric" />
        <ActionButton actionId="journal.log_daily" label="Save today’s check-in" onPress={saveDailyLog} loading={isSubmitting} />
      </Card>

      {message ? <StatusBanner title="Update" message={message} tone="info" /> : null}
      <Text style={styles.syncNote} onPress={() => syncNow()}>
        {isOnline ? `${isSyncing ? 'Syncing' : 'Online'} · ${pendingCount} pending changes · Tap to sync` : `Offline · ${pendingCount} changes waiting to sync`}
      </Text>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  timer: { fontSize: 38, fontWeight: '700', color: afyattudeColors.primary, textAlign: 'center', paddingVertical: 8 },
  body: { color: afyattudeColors.inkSecondary, fontSize: 14, lineHeight: 20 },
  mealRow: { gap: 8, paddingVertical: 10, borderTopWidth: 1, borderTopColor: afyattudeColors.border },
  mealMeta: { gap: 3 },
  mealTitle: { color: afyattudeColors.inkPrimary, fontWeight: '700' },
  choiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { color: afyattudeColors.inkPrimary, borderColor: afyattudeColors.borderStrong, borderWidth: 1, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 7 },
  choiceSelected: { color: afyattudeColors.onPrimary, backgroundColor: afyattudeColors.primary, borderColor: afyattudeColors.primary },
  syncNote: { color: afyattudeColors.inkSecondary, textAlign: 'center', padding: 8 },
});
