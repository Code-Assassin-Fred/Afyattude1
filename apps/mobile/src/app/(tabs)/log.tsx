import type { AiSchemas, NutritionSchemas } from '@afyattude/api-client';
import { generateUuidV4 } from '@afyattude/api-client';
import { CameraView, useCameraPermissions } from 'expo-camera';
import type { CameraView as CameraViewType } from 'expo-camera';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { ActionButton, Badge, Card, ScreenContainer, SectionTitle, StatusBanner, TextField } from '../../components/ThemeComponents';
import { useActionMutation } from '../../hooks/useActionMutation';
import { mobileApiClient } from '../../services/mobile-api';
import { useOfflineSync } from '../../services/app-providers';

type Food = NutritionSchemas['FoodItem'];
type MealSlot = NutritionSchemas['MealSlotType'];
const mealSlots: MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack_1', 'snack_2'];

export default function MealLogScreen() {
  const { store } = useOfflineSync();
  const { submit, isSubmitting, message, setMessage } = useActionMutation();
  const [query, setQuery] = useState('');
  const [foods, setFoods] = useState<Food[]>([]);
  const [selected, setSelected] = useState<Food | null>(null);
  const [grams, setGrams] = useState('100');
  const [mealTitle, setMealTitle] = useState('');
  const [slot, setSlot] = useState<MealSlot>('snack_1');
  const [barcode, setBarcode] = useState('');
  const [cameraMode, setCameraMode] = useState<'off' | 'barcode' | 'photo'>('off');
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [barcodeScanned, setBarcodeScanned] = useState(false);
  const [photoObjectKey, setPhotoObjectKey] = useState('');
  const [snapCandidates, setSnapCandidates] = useState<NutritionSchemas['SavedMealItemInput'][]>([]);
  const [clarifyingPrompts, setClarifyingPrompts] = useState<AiSchemas['SnapVerifyClarifyingPrompt'][]>([]);
  const [clarificationSelections, setClarificationSelections] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const cameraRef = useRef<CameraViewType>(null);

  const search = async () => {
    if (!query.trim()) return;
    try {
      const result = await mobileApiClient.nutrition.searchFoods({ q: query.trim(), limit: 15 });
      setFoods(result.items);
      await store.upsertFoods(result.items);
    } catch {
      setFoods(await store.searchFoods(query));
      setMessage('Search is offline; showing foods cached on this device.');
    }
  };

  const lookup = useCallback(async (value: string) => {
    const code = value.trim();
    if (!code) return;
    setBusy(true);
    try {
      const cached = await store.lookupBarcode(code);
      const food = cached ?? await mobileApiClient.nutrition.lookupBarcode(code);
      setPhotoObjectKey('');
      setSnapCandidates([]);
      setClarifyingPrompts([]);
      setSelected(food);
      setFoods([food]);
      setMealTitle(food.name);
      setMessage(cached ? 'Found in your offline food cache.' : `Found ${food.name}.`);
    } catch {
      setMessage('No matching food was found. You can search by name instead.');
    } finally {
      setBusy(false);
    }
  }, [setMessage, store]);

  const requestCamera = async (mode: 'barcode' | 'photo') => {
    if (!cameraPermission?.granted) {
      const result = await requestCameraPermission();
      if (!result.granted) {
        setMessage('Camera access is off. You can still search or enter a barcode manually.');
        return;
      }
    }
    if (mode === 'photo') {
      setPhotoObjectKey('');
      setSnapCandidates([]);
      setClarifyingPrompts([]);
      setClarificationSelections({});
    }
    setCameraMode(mode);
    setBarcodeScanned(false);
  };

  const scanBarcode = async (data: string) => {
    if (barcodeScanned) return;
    setBarcodeScanned(true);
    setBarcode(data);
    await lookup(data);
    setCameraMode('off');
  };

  const captureAndAnalyze = async () => {
    const photo = await cameraRef.current?.takePictureAsync({ quality: 0.8 });
    if (!photo?.uri) {
      setMessage('Unable to capture the meal photo. Please try again.');
      return;
    }
    setBusy(true);
    try {
      const image = await fetch(photo.uri);
      const blob = await image.blob();
      const contentType = blob.type === 'image/png' ? 'image/png' : 'image/jpeg';
      const upload = await mobileApiClient.snapVerify.presignUpload(
        { content_type: contentType, byte_size: blob.size },
        { idempotencyKey: generateUuidV4() },
      );
      const uploaded = await fetch(upload.upload_url, {
        method: 'PUT',
        headers: { 'Content-Type': contentType },
        body: blob,
      });
      if (!uploaded.ok) throw new Error('Photo upload failed; please try again.');
      const result = await mobileApiClient.snapVerify.analyzeMeal(
        { object_key: upload.object_key, caption: mealTitle || null },
        { idempotencyKey: generateUuidV4() },
      );
      setPhotoObjectKey(upload.object_key);
      setSnapCandidates(result.candidates.map((candidate) => ({
        food_id: candidate.food_id,
        grams: candidate.estimated_grams,
        household_qty_label: candidate.household_qty_label ?? null,
      })));
      setClarifyingPrompts(result.clarifying_prompts);
      setClarificationSelections({});
      if (result.candidates[0]) setMealTitle(result.candidates.map((item) => item.food_name).join(', '));
      setMessage('Review the suggested foods and portions, then confirm to save. Nothing was logged automatically.');
      setCameraMode('off');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Snap & Verify is unavailable right now.');
    } finally {
      setBusy(false);
    }
  };

  const refineSuggestions = async () => {
    if (!photoObjectKey) return;
    const answers = clarifyingPrompts
      .filter((prompt) => clarificationSelections[prompt.id])
      .map((prompt) => `${prompt.question}: ${clarificationSelections[prompt.id]}`);
    setBusy(true);
    try {
      const result = await mobileApiClient.snapVerify.analyzeMeal(
        {
          object_key: photoObjectKey,
          caption: [mealTitle, ...answers].filter(Boolean).join('; '),
        },
        { idempotencyKey: generateUuidV4() },
      );
      setSnapCandidates(result.candidates.map((candidate) => ({
        food_id: candidate.food_id,
        grams: candidate.estimated_grams,
        household_qty_label: candidate.household_qty_label ?? null,
      })));
      setClarifyingPrompts(result.clarifying_prompts);
      setClarificationSelections({});
      setMessage('Updated suggestions are ready. Please review foods and portions before confirming.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update the suggested breakdown.');
    } finally {
      setBusy(false);
    }
  };

  const logMeal = () => {
    if (!mealTitle.trim()) {
      setMessage('Choose a food or enter a meal name.');
      return;
    }
    const items = snapCandidates.length
      ? snapCandidates
      : selected
        ? [{ food_id: selected.id, grams: Number(grams) || 100 }]
        : [];
    if (items.some((item) => !Number.isFinite(item.grams) || item.grams <= 0)) {
      setMessage('Enter a portion greater than zero grams for every food.');
      return;
    }
    if (items.length === 0) {
      setMessage('Select a catalogue food before saving a meal.');
      return;
    }
    return submit('meal_log.create_manual', {
      log_date: new Date().toISOString().slice(0, 10),
      meal_slot: slot,
      logging_method: photoObjectKey ? 'snap_verify' : 'manual',
      title: mealTitle.trim(),
      photo_object_key: photoObjectKey || null,
      items,
    });
  };

  return (
    <ScreenContainer>
      <SectionTitle title="Log a meal" subtitle="Search the food catalogue, scan a barcode or review a meal photo." />

      <Card>
        <SectionTitle title="Search food" />
        <TextField label="Food name" value={query} onChangeText={setQuery} placeholder="e.g. githeri, avocado, eggs" />
        <ActionButton actionId="food.search" label="Search foods" onPress={search} variant="secondary" />
        {foods.map((food) => (
          <Text key={food.id} onPress={() => { setSelected(food); setMealTitle(food.name); setSnapCandidates([]); setPhotoObjectKey(''); setClarifyingPrompts([]); setClarificationSelections({}); }} style={[styles.food, selected?.id === food.id && styles.selected]}>
            {food.name} · {food.kcal_per_100g} kcal / 100g
          </Text>
        ))}
      </Card>

      <Card>
        <SectionTitle title="Barcode scanner" subtitle="Point your camera at a packaged-food barcode." />
        <TextField label="Barcode number" value={barcode} onChangeText={setBarcode} keyboardType="numeric" />
        <ActionButton actionId="food.lookup_barcode" label="Look up barcode" onPress={() => lookup(barcode)} variant="secondary" loading={busy} />
        <ActionButton actionId="food.lookup_barcode" label={cameraMode === 'barcode' ? 'Close scanner' : 'Scan barcode with camera'} onPress={() => cameraMode === 'barcode' ? setCameraMode('off') : requestCamera('barcode')} />
        {cameraMode === 'barcode' ? (
          <CameraView
            style={styles.camera}
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128'] }}
            onBarcodeScanned={({ data }) => scanBarcode(data)}
          />
        ) : null}
      </Card>

      <Card>
        <SectionTitle title="Snap & Verify" subtitle="Photo suggestions are editable and are never saved without your confirmation." />
        {cameraMode === 'photo' ? (
          <>
            <CameraView ref={cameraRef} mode="picture" style={styles.camera} />
            <ActionButton actionId="snap_verify.analyze_meal" label="Capture and analyze" onPress={captureAndAnalyze} loading={busy} />
            <ActionButton actionId="snap_verify.presign_upload" label="Cancel camera" onPress={() => setCameraMode('off')} variant="secondary" />
          </>
        ) : (
          <ActionButton actionId="snap_verify.presign_upload" label="Take a meal photo" onPress={() => requestCamera('photo')} />
        )}
        {snapCandidates.length > 0 ? (
          <View style={styles.candidates}>
            <Badge label="Review suggested breakdown" tone="warning" />
            {snapCandidates.map((item, index) => (
              <View key={`${item.food_id}-${index}`} style={styles.candidate}>
                <Text style={styles.body}>{mealTitle.split(', ')[index] ?? 'Suggested food'}</Text>
                <TextField
                  label="Confirm or adjust portion (g)"
                  value={String(item.grams)}
                  onChangeText={(value) => setSnapCandidates((current) => current.map((candidate, candidateIndex) => (
                    candidateIndex === index ? { ...candidate, grams: Number(value) || 0 } : candidate
                  )))}
                  keyboardType="decimal-pad"
                />
              </View>
            ))}
          </View>
        ) : null}
        {clarifyingPrompts.map((prompt) => (
          <View key={prompt.id} style={styles.candidates}>
            <Text style={styles.body}>{prompt.question}</Text>
            <View style={styles.slotRow}>
              {prompt.options.map((option) => (
                <Text
                  key={option}
                  onPress={() => setClarificationSelections((current) => ({ ...current, [prompt.id]: option }))}
                  style={[styles.slot, clarificationSelections[prompt.id] === option && styles.selected]}
                >{option}</Text>
              ))}
            </View>
          </View>
        ))}
        {clarifyingPrompts.length > 0 ? (
          <ActionButton
            actionId="snap_verify.analyze_meal"
            label="Update suggestions with my answers"
            onPress={refineSuggestions}
            disabled={clarifyingPrompts.some((prompt) => !clarificationSelections[prompt.id])}
            loading={busy}
            variant="secondary"
          />
        ) : null}
      </Card>

      <Card>
        <SectionTitle title="Confirm meal log" subtitle="You control what gets saved to your journal." />
        <TextField label="Meal title" value={mealTitle} onChangeText={setMealTitle} />
        {!snapCandidates.length ? <TextField label="Portion size (g)" value={grams} onChangeText={setGrams} keyboardType="numeric" /> : null}
        <View style={styles.slotRow}>
          {mealSlots.map((mealSlot) => (
            <Text key={mealSlot} onPress={() => setSlot(mealSlot)} style={[styles.slot, slot === mealSlot && styles.selected]}>{mealSlot}</Text>
          ))}
        </View>
        <ActionButton actionId="meal_log.create_manual" label="Confirm and save meal" onPress={logMeal} loading={isSubmitting} />
      </Card>
      {busy ? <ActivityIndicator /> : null}
      {message ? <StatusBanner title="Meal logging" message={message} tone="info" /> : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  food: { padding: 10, borderWidth: 1, borderColor: '#D5DED8', borderRadius: 8, color: '#18372C' },
  selected: { borderColor: '#144D36', backgroundColor: '#E8F0EA', color: '#144D36' },
  camera: { height: 260, width: '100%', borderRadius: 16, overflow: 'hidden' },
  body: { color: '#3F5149', fontSize: 14 },
  candidates: { gap: 8, paddingTop: 8 },
  candidate: { gap: 6, paddingVertical: 6 },
  slotRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: { color: '#18372C', borderWidth: 1, borderColor: '#B9C9BF', borderRadius: 16, paddingHorizontal: 10, paddingVertical: 7 },
});
