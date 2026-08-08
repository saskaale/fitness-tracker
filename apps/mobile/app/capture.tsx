import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
  type FlashMode,
} from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { ApiError, groundBarcode } from "../src/api/client";
import {
  createManualMeal,
  logMealFromPhoto,
  logMealFromText,
} from "../src/db/repositories/meals";
import { kickJobRunner } from "../src/jobs/runner";
import { newId } from "../src/lib/id";
import { prepareMealPhoto } from "../src/lib/mealPhoto";
import { Button } from "../src/ui/Button";
import { colors, radius, spacing, typography } from "../src/theme/tokens";

type Sheet = "camera" | "describe" | "manual";

const BARCODE_TYPES = ["ean13", "ean8", "upc_a", "upc_e", "code128"] as const;

type DraftItem = {
  name: string;
  calories: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
};

const emptyItem = (): DraftItem => ({
  name: "",
  calories: "",
  proteinG: "",
  carbsG: "",
  fatG: "",
});

const isWeb = Platform.OS === "web";

export default function CaptureScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const cameraRef = useRef<CameraView>(null);
  const barcodeLock = useRef(false);

  const [permission, requestPermission] = useCameraPermissions();
  const [sheet, setSheet] = useState<Sheet>("camera");
  const [scanBarcode, setScanBarcode] = useState(false);
  const [flash, setFlash] = useState<FlashMode>("off");
  const [facing, setFacing] = useState<"back" | "front">("back");
  const [freezeUri, setFreezeUri] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [description, setDescription] = useState("");
  const [mealName, setMealName] = useState("");
  const [items, setItems] = useState<DraftItem[]>([emptyItem()]);

  const cameraReady = !!permission?.granted && !isWeb;

  const dismiss = useCallback(() => {
    if (router.canDismiss()) {
      router.dismiss();
      return;
    }
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/");
  }, [router]);

  const submitPhotoUri = useCallback(
    async (uri: string) => {
      setBusy(true);
      try {
        const mealId = newId();
        const prepared = await prepareMealPhoto(uri, mealId);
        await logMealFromPhoto({ id: mealId, imageUri: prepared.imageUri });
        kickJobRunner();
        dismiss();
      } catch (err) {
        setFreezeUri(null);
        Alert.alert(err instanceof Error ? err.message : t("errors.generic"));
      } finally {
        setBusy(false);
      }
    },
    [dismiss, t],
  );

  async function onShutter() {
    if (busy) return;
    if (!cameraRef.current) return;
    try {
      setBusy(true);
      const photo = await cameraRef.current.takePictureAsync({
        quality: 1,
        skipProcessing: false,
      });
      if (!photo?.uri) {
        setBusy(false);
        return;
      }
      setFreezeUri(photo.uri);
      // Brief freeze so the shutter feels intentional, then persist + dismiss
      await new Promise((r) => setTimeout(r, 160));
      const mealId = newId();
      const prepared = await prepareMealPhoto(photo.uri, mealId);
      await logMealFromPhoto({ id: mealId, imageUri: prepared.imageUri });
      kickJobRunner();
      dismiss();
    } catch (err) {
      setFreezeUri(null);
      Alert.alert(err instanceof Error ? err.message : t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  async function pickFromLibrary() {
    if (busy) return;
    const current = await ImagePicker.getMediaLibraryPermissionsAsync();
    if (!current.granted) {
      const asked = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!asked.granted) {
        Alert.alert(t("capture.permissionLibrary"));
        return;
      }
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 1,
      allowsEditing: false,
    });
    if (result.canceled || !result.assets[0]?.uri) return;
    setFreezeUri(result.assets[0].uri);
    await submitPhotoUri(result.assets[0].uri);
  }

  async function analyzeText() {
    if (!description.trim()) {
      Alert.alert(t("capture.needDescription"));
      return;
    }
    setBusy(true);
    try {
      await logMealFromText(description.trim());
      kickJobRunner();
      dismiss();
    } catch (err) {
      Alert.alert(err instanceof Error ? err.message : t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  function startBarcodeScan() {
    if (isWeb) {
      Alert.alert(t("capture.barcodeWebNote"));
      return;
    }
    if (!permission?.granted) {
      void requestPermission();
      return;
    }
    barcodeLock.current = false;
    setScanBarcode(true);
    setSheet("camera");
  }

  const onBarcodeScanned = useCallback(
    async (result: BarcodeScanningResult) => {
      if (!scanBarcode || busy || barcodeLock.current) return;
      const code = result.data?.replace(/\D/g, "") ?? "";
      if (code.length < 8) return;

      barcodeLock.current = true;
      setBusy(true);
      try {
        const product = await groundBarcode(code);
        await createManualMeal({
          name: product.name,
          source: "barcode",
          rawInput: code,
          items: [
            {
              name: product.name,
              quantity: product.quantity,
              unit: product.unit,
              grams: product.grams,
              calories: product.calories,
              proteinG: product.proteinG,
              carbsG: product.carbsG,
              fatG: product.fatG,
              fiberG: product.fiberG,
              confidence: 1,
              sourceDb: product.sourceDb,
              sourceRef: product.sourceRef,
            },
          ],
        });
        dismiss();
      } catch (err) {
        barcodeLock.current = false;
        const notFound = err instanceof ApiError && err.status === 404;
        Alert.alert(
          notFound
            ? t("capture.barcodeNotFound")
            : err instanceof Error
              ? err.message
              : t("errors.generic"),
        );
      } finally {
        setBusy(false);
      }
    },
    [busy, dismiss, scanBarcode, t],
  );

  function updateItem(index: number, patch: Partial<DraftItem>) {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  async function saveManual() {
    const cleaned = items
      .map((item) => ({
        name: item.name.trim(),
        calories: Number(item.calories) || 0,
        proteinG: Number(item.proteinG) || 0,
        carbsG: Number(item.carbsG) || 0,
        fatG: Number(item.fatG) || 0,
      }))
      .filter((item) => item.name.length > 0);

    if (!mealName.trim()) {
      Alert.alert(t("capture.needName"));
      return;
    }
    if (cleaned.length === 0) {
      Alert.alert(t("capture.needItem"));
      return;
    }

    setBusy(true);
    try {
      await createManualMeal({
        name: mealName.trim(),
        items: cleaned.map((item) => ({
          name: item.name,
          calories: item.calories,
          proteinG: item.proteinG,
          carbsG: item.carbsG,
          fatG: item.fatG,
          unit: "serving",
          quantity: 1,
          confidence: 1,
        })),
      });
      dismiss();
    } finally {
      setBusy(false);
    }
  }

  const bottomPad = Math.max(insets.bottom, spacing.md) + spacing.md;
  const previewMinHeight = Math.max(height * 0.62, 360);

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      {sheet === "camera" ? (
        <View style={[styles.topBar, { paddingTop: insets.top + spacing.sm }]}>
          <ChromeButton label="✕" onPress={dismiss} a11y={t("common.cancel")} />
          {cameraReady ? (
            <View style={styles.topRight}>
              <ChromeButton
                label={flash === "on" ? "⚡" : "↯"}
                onPress={() => setFlash((f) => (f === "off" ? "on" : "off"))}
                a11y={t("capture.flash")}
                active={flash === "on"}
              />
              <ChromeButton
                label="⟲"
                onPress={() => setFacing((f) => (f === "back" ? "front" : "back"))}
                a11y={t("capture.flip")}
              />
            </View>
          ) : (
            <View style={{ width: 44 }} />
          )}
        </View>
      ) : null}

      {/* Live / frozen camera layer */}
      <View
        style={[
          styles.cameraStage,
          { minHeight: previewMinHeight, marginTop: insets.top + 56 },
        ]}
      >
        {cameraReady && sheet === "camera" && !freezeUri ? (
          <CameraView
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            facing={facing}
            flash={flash}
            mode="picture"
            barcodeScannerSettings={
              scanBarcode ? { barcodeTypes: [...BARCODE_TYPES] } : undefined
            }
            onBarcodeScanned={scanBarcode ? (r) => void onBarcodeScanned(r) : undefined}
          />
        ) : null}

        {freezeUri ? (
          <Image source={{ uri: freezeUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : null}

        {scanBarcode && cameraReady && sheet === "camera" && !freezeUri ? (
          <View style={styles.barcodeGuide} pointerEvents="none">
            <View style={styles.barcodeFrame} />
            <Text style={styles.barcodeGuideText}>{t("capture.barcodeHint")}</Text>
          </View>
        ) : null}

        {!cameraReady && sheet === "camera" && !freezeUri ? (
          <View style={styles.permissionPane}>
            <Text style={styles.permissionTitle}>{t("capture.permissionTitle")}</Text>
            <Text style={styles.permissionBody}>{t("capture.permissionCamera")}</Text>
            {!isWeb && permission && !permission.granted ? (
              <Button
                label={t("capture.enableCamera")}
                onPress={() => void requestPermission()}
                style={{ marginTop: spacing.lg, alignSelf: "stretch" }}
              />
            ) : null}
            {isWeb ? (
              <Text style={[styles.permissionBody, { marginTop: spacing.md }]}>
                {t("capture.webCameraNote")}
              </Text>
            ) : null}
            <Button
              label={t("capture.pickPhoto")}
              variant="secondary"
              onPress={() => void pickFromLibrary()}
              style={{ marginTop: spacing.md, alignSelf: "stretch" }}
            />
          </View>
        ) : null}

        {busy && (freezeUri || scanBarcode) ? (
          <View style={styles.busyOverlay}>
            <ActivityIndicator color={colors.accent} size="large" />
            {scanBarcode ? (
              <Text style={styles.busyLabel}>{t("capture.barcodeLookingUp")}</Text>
            ) : null}
          </View>
        ) : null}
      </View>

      {/* Bottom controls — camera mode */}
      {sheet === "camera" ? (
        <View style={[styles.bottom, { paddingBottom: bottomPad }]}>
          <Pressable
            onPress={() => {
              setScanBarcode(false);
              setSheet("describe");
            }}
            style={styles.describeChip}
            accessibilityRole="button"
          >
            <Text style={styles.describeChipIcon}>Aa</Text>
            <Text style={styles.describeChipText} numberOfLines={1}>
              {t("capture.describeInstead")}
            </Text>
          </Pressable>

          <View style={styles.shutterRow}>
            <Pressable
              onPress={() => {
                setScanBarcode(false);
                void pickFromLibrary();
              }}
              style={styles.sideAction}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={t("capture.pickPhoto")}
            >
              <View style={styles.libraryGlyph}>
                <Text style={styles.libraryGlyphText}>▢</Text>
              </View>
              <Text style={styles.sideLabel}>{t("capture.pickPhoto")}</Text>
            </Pressable>

            <Pressable
              onPress={() => void onShutter()}
              disabled={busy || !cameraReady || scanBarcode}
              style={({ pressed }) => [
                styles.shutterOuter,
                (!cameraReady || busy || scanBarcode) && styles.shutterDisabled,
                pressed && styles.shutterPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={t("capture.shutter")}
            >
              <View style={styles.shutterInner} />
            </Pressable>

            <Pressable
              onPress={() => {
                if (scanBarcode) {
                  setScanBarcode(false);
                  return;
                }
                startBarcodeScan();
              }}
              style={styles.sideAction}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={t("capture.modeBarcode")}
            >
              <View style={[styles.libraryGlyph, scanBarcode && styles.libraryGlyphActive]}>
                <Text style={styles.libraryGlyphText}>⌗</Text>
              </View>
              <Text style={[styles.sideLabel, scanBarcode && styles.sideLabelActive]}>
                {t("capture.modeBarcode")}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* Describe overlay */}
      {sheet === "describe" ? (
        <KeyboardAvoidingView
          style={[styles.overlay, { paddingTop: insets.top + spacing.sm }]}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={[styles.overlayCard, { paddingBottom: bottomPad }]}>
            <View style={styles.overlayHeader}>
              <ChromeButton label="✕" onPress={dismiss} a11y={t("common.cancel")} />
              <Text style={styles.overlayTitle}>{t("capture.modeText")}</Text>
              <Pressable onPress={() => setSheet("camera")} hitSlop={12} style={styles.overlayEnd}>
                <Text style={styles.overlayClose}>{t("capture.backToCamera")}</Text>
              </Pressable>
            </View>
            <Text style={styles.overlayHint}>{t("capture.textHint")}</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder={t("capture.textPlaceholder")}
              placeholderTextColor={colors.muted}
              style={styles.textArea}
              multiline
              textAlignVertical="top"
              autoFocus
              returnKeyType="done"
              blurOnSubmit
              onSubmitEditing={() => void analyzeText()}
            />
            <Button
              label={busy ? t("common.saving") : t("capture.analyze")}
              onPress={() => void analyzeText()}
              disabled={busy}
            />
            <Pressable
              onPress={() => setSheet("manual")}
              style={{ marginTop: spacing.lg, alignItems: "center" }}
            >
              <Text style={styles.link}>{t("capture.enterManually")}</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      ) : null}

      {/* Manual overlay */}
      {sheet === "manual" ? (
        <KeyboardAvoidingView
          style={[styles.overlay, { paddingTop: insets.top + spacing.sm }]}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            style={styles.overlayScroll}
            contentContainerStyle={[styles.overlayCard, { paddingBottom: bottomPad + 24 }]}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.overlayHeader}>
              <ChromeButton label="✕" onPress={dismiss} a11y={t("common.cancel")} />
              <Text style={styles.overlayTitle}>{t("capture.modeManual")}</Text>
              <Pressable onPress={() => setSheet("camera")} hitSlop={12} style={styles.overlayEnd}>
                <Text style={styles.overlayClose}>{t("capture.backToCamera")}</Text>
              </Pressable>
            </View>
            <Text style={styles.overlayHint}>{t("capture.manualHint")}</Text>

            <Text style={styles.label}>{t("capture.mealName")}</Text>
            <TextInput
              value={mealName}
              onChangeText={setMealName}
              placeholder={t("capture.mealNamePlaceholder")}
              placeholderTextColor={colors.muted}
              style={styles.input}
            />

            <Text style={[styles.label, { marginTop: spacing.xl }]}>{t("capture.items")}</Text>
            {items.map((item, index) => (
              <View key={index} style={styles.itemCard}>
                <TextInput
                  value={item.name}
                  onChangeText={(name) => updateItem(index, { name })}
                  placeholder={t("capture.foodNamePlaceholder")}
                  placeholderTextColor={colors.muted}
                  style={styles.input}
                />
                <View style={styles.row}>
                  <Field
                    label={t("common.kcal")}
                    value={item.calories}
                    onChange={(calories) => updateItem(index, { calories })}
                  />
                  <Field
                    label="P"
                    value={item.proteinG}
                    onChange={(proteinG) => updateItem(index, { proteinG })}
                  />
                  <Field
                    label="C"
                    value={item.carbsG}
                    onChange={(carbsG) => updateItem(index, { carbsG })}
                  />
                  <Field
                    label="F"
                    value={item.fatG}
                    onChange={(fatG) => updateItem(index, { fatG })}
                  />
                </View>
              </View>
            ))}

            <Button
              label={t("capture.addItem")}
              variant="secondary"
              onPress={() => setItems((prev) => [...prev, emptyItem()])}
              style={{ marginBottom: spacing.lg }}
            />
            <Button
              label={busy ? t("common.saving") : t("capture.looksRight")}
              onPress={() => void saveManual()}
              disabled={busy}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      ) : null}
    </View>
  );
}

function ChromeButton({
  label,
  onPress,
  a11y,
  active,
}: {
  label: string;
  onPress: () => void;
  a11y: string;
  active?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={({ pressed }) => [
        styles.chromeBtn,
        active && styles.chromeBtnActive,
        pressed && { opacity: 0.85 },
      ]}
    >
      <Text style={styles.chromeBtnText}>{label}</Text>
    </Pressable>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType="decimal-pad"
        placeholder="0"
        placeholderTextColor={colors.muted}
        style={styles.fieldInput}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  cameraStage: {
    flex: 1,
    marginHorizontal: spacing.xl,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    zIndex: 2,
  },
  topRight: { flexDirection: "row", gap: spacing.sm },
  chromeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  chromeBtnActive: {
    backgroundColor: colors.accentMuted,
    borderColor: colors.accent,
  },
  chromeBtnText: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "600",
  },
  permissionPane: {
    ...StyleSheet.absoluteFill,
    justifyContent: "center",
    padding: spacing.xxl,
    backgroundColor: colors.surface,
  },
  permissionTitle: {
    ...typography.headline,
    color: colors.text,
    marginBottom: spacing.sm,
  },
  permissionBody: {
    ...typography.body,
    color: colors.muted,
  },
  busyOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(250,249,247,0.55)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 3,
    gap: spacing.md,
  },
  busyLabel: {
    ...typography.caption,
    color: colors.text,
    fontWeight: "600",
  },
  barcodeGuide: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
    gap: spacing.lg,
  },
  barcodeFrame: {
    width: "72%",
    maxWidth: 280,
    height: 120,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.accent,
    backgroundColor: "transparent",
  },
  barcodeGuideText: {
    ...typography.caption,
    color: colors.text,
    fontWeight: "600",
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    overflow: "hidden",
  },
  bottom: {
    backgroundColor: colors.bg,
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.xl,
    gap: spacing.xl,
  },
  describeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 48,
  },
  describeChipIcon: {
    ...typography.caption,
    color: colors.accent,
    fontWeight: "700",
  },
  describeChipText: {
    ...typography.body,
    color: colors.text,
    flex: 1,
  },
  shutterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sideAction: {
    width: 72,
    alignItems: "center",
    gap: 6,
  },
  libraryGlyph: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  libraryGlyphActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentMuted,
  },
  libraryGlyphText: {
    color: colors.text,
    fontWeight: "700",
    fontSize: 14,
  },
  sideLabel: {
    ...typography.caption,
    color: colors.muted,
    textAlign: "center",
  },
  sideLabelActive: {
    color: colors.accent,
    fontWeight: "600",
  },
  shutterOuter: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 4,
    borderColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  shutterInner: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: colors.accent,
  },
  shutterPressed: {
    transform: [{ scale: 0.94 }],
  },
  shutterDisabled: {
    opacity: 0.35,
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.bg,
    zIndex: 10,
  },
  overlayScroll: {
    flex: 1,
  },
  overlayCard: {
    backgroundColor: colors.bg,
    flexGrow: 1,
    padding: spacing.xl,
    paddingTop: spacing.md,
  },
  overlayHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginBottom: spacing.md,
    minHeight: 44,
  },
  overlayTitle: {
    ...typography.headline,
    color: colors.text,
    flex: 1,
    textAlign: "center",
  },
  overlayEnd: {
    minWidth: 44,
    alignItems: "flex-end",
    justifyContent: "center",
  },
  overlayClose: {
    ...typography.caption,
    color: colors.accent,
    fontWeight: "600",
  },
  overlayHint: {
    ...typography.caption,
    color: colors.muted,
    marginBottom: spacing.lg,
  },
  link: {
    ...typography.caption,
    color: colors.accent,
    fontWeight: "600",
  },
  label: {
    ...typography.caption,
    color: colors.muted,
    fontWeight: "600",
    marginBottom: spacing.sm,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  input: {
    ...typography.body,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    color: colors.text,
  },
  textArea: {
    ...typography.body,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    color: colors.text,
    minHeight: 140,
    marginBottom: spacing.xl,
  },
  itemCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  row: { flexDirection: "row", gap: spacing.sm },
  field: { flex: 1, gap: 4 },
  fieldLabel: { ...typography.caption, color: colors.muted },
  fieldInput: {
    ...typography.body,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    color: colors.text,
    fontVariant: ["tabular-nums"],
  },
});
