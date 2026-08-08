import { Platform } from "react-native";
import * as ImageManipulator from "expo-image-manipulator";
import * as FileSystem from "expo-file-system/legacy";

const MAX_EDGE = 1024;
const JPEG_QUALITY = 0.7;

/**
 * Resize longest edge to 1024px, JPEG q0.7, persist under documentDirectory.
 * Returns local file URI + base64 (without data: prefix).
 */
export async function prepareMealPhoto(
  sourceUri: string,
  mealId: string,
): Promise<{ imageUri: string; base64: string }> {
  const probe = await ImageManipulator.manipulateAsync(sourceUri, [], {
    compress: 1,
    format: ImageManipulator.SaveFormat.JPEG,
  });

  const actions =
    probe.width >= probe.height
      ? probe.width > MAX_EDGE
        ? [{ resize: { width: MAX_EDGE } }]
        : []
      : probe.height > MAX_EDGE
        ? [{ resize: { height: MAX_EDGE } }]
        : [];

  const result = await ImageManipulator.manipulateAsync(sourceUri, actions, {
    compress: JPEG_QUALITY,
    format: ImageManipulator.SaveFormat.JPEG,
    base64: true,
  });

  if (!result.base64) {
    throw new Error("Failed to encode meal photo");
  }

  let imageUri = result.uri;

  if (Platform.OS !== "web" && FileSystem.documentDirectory) {
    const dir = `${FileSystem.documentDirectory}meals/`;
    const info = await FileSystem.getInfoAsync(dir);
    if (!info.exists) {
      await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
    }
    const dest = `${dir}${mealId}.jpg`;
    await FileSystem.copyAsync({ from: result.uri, to: dest });
    imageUri = dest;
  }

  return { imageUri, base64: result.base64 };
}

export async function readImageBase64(imageUri: string): Promise<string> {
  if (imageUri.startsWith("data:")) {
    const idx = imageUri.indexOf(",");
    return idx >= 0 ? imageUri.slice(idx + 1) : imageUri;
  }

  if (Platform.OS === "web") {
    const res = await fetch(imageUri);
    const blob = await res.blob();
    const buffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]!);
    }
    return btoa(binary);
  }

  return FileSystem.readAsStringAsync(imageUri, {
    encoding: FileSystem.EncodingType.Base64,
  });
}
