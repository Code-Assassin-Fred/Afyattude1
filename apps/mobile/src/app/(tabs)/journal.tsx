import type { CoreSchemas } from '@afyattude/api-client';
import { afyattudeColors } from '@afyattude/ui-tokens';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ActionButton, Badge, Card, ScreenContainer, SectionTitle, StatusBanner, TextField } from '../../components/ThemeComponents';
import { useActionMutation } from '../../hooks/useActionMutation';
import { useAuthSession } from '../../services/app-providers';
import { mobileApiClient } from '../../services/mobile-api';

const weekStart = () => {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
};

export default function JournalScreen() {
  const { profile } = useAuthSession();
  const { submit, isSubmitting, message, setMessage } = useActionMutation();
  const [weekNumber, setWeekNumber] = useState(1);
  const [prefill, setPrefill] = useState<CoreSchemas['WeeklyCheckinPrefill'] | null>(null);
  const [themes, setThemes] = useState<CoreSchemas['WeeklyTheme'][]>([]);
  const [charts, setCharts] = useState<CoreSchemas['ProgressChartsResponse'] | null>(null);
  const [weight, setWeight] = useState('');
  const [waist, setWaist] = useState('');
  const [wins, setWins] = useState('');
  const [challenges, setChallenges] = useState('');
  const [adjustments, setAdjustments] = useState('');
  const [cycleDay, setCycleDay] = useState('');
  const [flow, setFlow] = useState<NonNullable<CoreSchemas['FertilityLogInput']['menstrual_flow']>>('none');
  const [ovulation, setOvulation] = useState<NonNullable<CoreSchemas['FertilityLogInput']['ovulation_indicator']>>('none');
  const [temperature, setTemperature] = useState('');
  const [symptoms, setSymptoms] = useState('');

  const start = useMemo(() => profile?.program_start_date ? new Date(`${profile.program_start_date}T00:00:00Z`) : new Date(weekStart()), [profile?.program_start_date]);

  const load = useCallback(async () => {
    try {
      const currentWeek = Math.max(1, Math.floor((Date.parse(`${weekStart()}T00:00:00Z`) - start.getTime()) / (7 * 86_400_000)) + 1);
      setWeekNumber(currentWeek);
      const [weeklyPrefill, themeResponse, chartResponse] = await Promise.all([
        mobileApiClient.journal.prefillWeeklyCheckin({ week_number: currentWeek }),
        mobileApiClient.journal.listWeeklyThemes(),
        mobileApiClient.journal.getProgressCharts({ days: 30 }),
      ]);
      setPrefill(weeklyPrefill);
      setThemes(themeResponse.themes);
      setCharts(chartResponse);
      setWeight(weeklyPrefill.prefilled_weight_kg == null ? '' : String(weeklyPrefill.prefilled_weight_kg));
      setWaist(weeklyPrefill.prefilled_waist_cm == null ? '' : String(weeklyPrefill.prefilled_waist_cm));
    } catch {
      setMessage('Check-ins and progress trends will appear when you are connected.');
    }
  }, [setMessage, start]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const submitWeekly = () => {
    const payload: CoreSchemas['WeeklyCheckinInput'] = {
      week_number: prefill?.week_number ?? weekNumber,
      week_start_date: prefill?.week_start_date ?? weekStart(),
      confirmed_weight_kg: weight ? Number(weight) : null,
      confirmed_waist_cm: waist ? Number(waist) : null,
      wins: wins || null,
      challenges: challenges || null,
      next_week_adjustments: adjustments || null,
    };
    return submit('checkin.submit_weekly', { ...payload });
  };

  const saveFertility = () => {
    const payload: CoreSchemas['FertilityLogInput'] = {
      cycle_day: cycleDay ? Number(cycleDay) : null,
      menstrual_flow: flow,
      ovulation_indicator: ovulation,
      basal_body_temp_c: temperature ? Number(temperature) : null,
      pcos_symptoms: symptoms.split(',').map((item) => item.trim()).filter(Boolean),
    };
    return submit('fertility.log_cycle', { log_date: new Date().toISOString().slice(0, 10), ...payload });
  };

  const latest = charts?.series[charts.series.length - 1];
  const selectedTheme = themes.find((theme) => theme.week_number === weekNumber);

  return (
    <ScreenContainer>
      <SectionTitle title="Weekly check-in & progress" subtitle="Review your week and decide on one small next step." />

      {selectedTheme ? (
        <Card elevated>
          <Badge label={`Week ${selectedTheme.week_number} · ${selectedTheme.stage_name}`} tone="accent" />
          <Text style={styles.themeTitle}>{selectedTheme.title}</Text>
          <Text style={styles.body}>{selectedTheme.summary}</Text>
          <Text style={styles.prompt}>{selectedTheme.reflection_prompt}</Text>
          <Text style={styles.body}>“{selectedTheme.daily_affirmation}”</Text>
        </Card>
      ) : null}

      <Card>
        <SectionTitle title={`Week ${prefill?.week_number ?? weekNumber}`} subtitle="Your recent averages are prefilled from daily logs. Confirm or update them." />
        {prefill ? (
          <View style={styles.metrics}>
            <Badge label={`Avg glucose ${prefill.prefilled_avg_fasting_glucose_mmol ?? '—'} mmol/L`} />
            <Badge label={`Avg net carbs ${prefill.prefilled_avg_daily_net_carbs_g ?? '—'} g`} />
            <Badge label={`Avg steps ${prefill.prefilled_avg_daily_steps ?? '—'}`} />
          </View>
        ) : null}
        <TextField label="Weight (kg)" value={weight} onChangeText={setWeight} keyboardType="decimal-pad" />
        <TextField label="Waist (cm)" value={waist} onChangeText={setWaist} keyboardType="decimal-pad" />
        <TextField label="A win from this week" value={wins} onChangeText={setWins} multiline />
        <TextField label="A challenge" value={challenges} onChangeText={setChallenges} multiline />
        <TextField label="One adjustment for next week" value={adjustments} onChangeText={setAdjustments} multiline />
        <ActionButton actionId="checkin.submit_weekly" label="Submit weekly check-in" onPress={submitWeekly} loading={isSubmitting} />
      </Card>

      <Card>
        <SectionTitle title="Progress snapshot" subtitle="Your latest recorded data points." />
        {latest ? (
          <View style={styles.metrics}>
            {latest.weight_kg != null ? <Badge label={`Weight ${latest.weight_kg} kg`} tone="success" /> : null}
            {latest.waist_cm != null ? <Badge label={`Waist ${latest.waist_cm} cm`} tone="success" /> : null}
            {latest.fasting_glucose_mmol != null ? <Badge label={`Fasting glucose ${latest.fasting_glucose_mmol} mmol/L`} tone="info" /> : null}
            {latest.fasting_hours != null ? <Badge label={`Fasting ${latest.fasting_hours} h`} tone="accent" /> : null}
          </View>
        ) : <Text style={styles.body}>Your progress chart will build as you log check-ins.</Text>}
        {charts?.series.slice(-7).map((point) => (
          <View key={point.date} style={styles.chartRow}>
            <Text style={styles.date}>{point.date.slice(5)}</Text>
            <Text style={styles.body}>{point.weight_kg == null ? '—' : `${point.weight_kg} kg`} · {point.energy_level == null ? '—' : `energy ${point.energy_level}`}</Text>
          </View>
        ))}
      </Card>

      {profile?.fertility_module_enabled ? (
        <Card>
          <SectionTitle title="Optional cycle tracking" subtitle="Private and optional; leave fields blank if you do not wish to track." />
          <TextField label="Cycle day" value={cycleDay} onChangeText={setCycleDay} keyboardType="numeric" />
          <Text style={styles.label}>Menstrual flow</Text>
          <View style={styles.metrics}>
            {(['none', 'spotting', 'light', 'medium', 'heavy'] as const).map((value) => (
              <Text key={value} onPress={() => setFlow(value)} style={[styles.chip, flow === value && styles.activeChip]}>{value}</Text>
            ))}
          </View>
          <Text style={styles.label}>Ovulation indicator</Text>
          <View style={styles.metrics}>
            {(['none', 'lh_surge', 'cervical_mucus', 'confirmed'] as const).map((value) => (
              <Text key={value} onPress={() => setOvulation(value)} style={[styles.chip, ovulation === value && styles.activeChip]}>{value.replace(/_/g, ' ')}</Text>
            ))}
          </View>
          <TextField label="Basal body temperature (°C)" value={temperature} onChangeText={setTemperature} keyboardType="decimal-pad" />
          <TextField label="Symptoms (comma separated)" value={symptoms} onChangeText={setSymptoms} />
          <ActionButton actionId="fertility.log_cycle" label="Save cycle note" onPress={saveFertility} loading={isSubmitting} />
        </Card>
      ) : (
        <Card>
          <SectionTitle title="Optional cycle tracking" subtitle="You can enable this in your profile at any time." />
          <Text style={styles.body}>Fertility and cycle tracking is off. Your other check-ins work independently.</Text>
        </Card>
      )}
      {message ? <StatusBanner title="Check-in update" message={message} tone="info" /> : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  themeTitle: { color: afyattudeColors.inkPrimary, fontSize: 20, fontWeight: '700' },
  body: { color: afyattudeColors.inkSecondary, fontSize: 14, lineHeight: 20 },
  prompt: { color: afyattudeColors.inkPrimary, fontSize: 15, fontWeight: '600' },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chartRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: 1, borderTopColor: afyattudeColors.border },
  date: { color: afyattudeColors.inkPrimary, fontWeight: '600' },
  label: { color: afyattudeColors.inkSecondary, fontWeight: '600' },
  chip: { color: afyattudeColors.inkPrimary, borderWidth: 1, borderColor: afyattudeColors.borderStrong, borderRadius: 16, padding: 8 },
  activeChip: { color: afyattudeColors.onPrimary, borderColor: afyattudeColors.primary, backgroundColor: afyattudeColors.primary },
});
