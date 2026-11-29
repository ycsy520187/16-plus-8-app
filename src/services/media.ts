import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library';
import { Directory, File, Paths } from 'expo-file-system';
import type { MealPhoto } from '@/src/types';

export interface SavePhotoResult {
  localUri: string;
  savedToAlbum: boolean;
  albumAssetId?: string;
  albumName?: string;
}

export async function getCameraPermissionGranted(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const res = await ImagePicker.getCameraPermissionsAsync();
  return res.granted;
}

export async function requestCameraPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const res = await ImagePicker.requestCameraPermissionsAsync();
  return res.granted;
}

export async function getMediaLibraryPermissionGranted(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const res = await MediaLibrary.getPermissionsAsync(false, ['photo']);
    return res.granted;
  } catch {
    const res = await MediaLibrary.getPermissionsAsync();
    return res.granted;
  }
}

export async function requestMediaLibraryPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const res = await MediaLibrary.requestPermissionsAsync(false, ['photo']);
    return res.granted;
  } catch {
    const res = await MediaLibrary.requestPermissionsAsync();
    return res.granted;
  }
}

/** 调用系统相机拍照 */
export async function captureMealPhoto(): Promise<string | null> {
  if (Platform.OS === 'web') {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.82,
    });
    if (res.canceled || !res.assets?.[0]?.uri) return null;
    return res.assets[0].uri;
  }

  const granted = await requestCameraPermission();
  if (!granted) return null;

  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 0.85,
  });

  if (result.canceled || !result.assets?.[0]?.uri) {
    return null;
  }
  return result.assets[0].uri;
}

/** 从相册选择餐食照片 */
export async function pickMealPhotoFromLibrary(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 0.85,
  });

  if (result.canceled || !result.assets?.[0]?.uri) {
    return null;
  }
  return result.assets[0].uri;
}

/**
 * 兜底：若未授予相册权限，将照片保存在手机本地 App 目录（纯本地，不上传服务器）
 */
function persistToAppDocuments(sourceUri: string): string {
  if (Platform.OS === 'web') return sourceUri;
  try {
    const mealsDir = new Directory(Paths.document, 'meals');
    if (!mealsDir.exists) {
      mealsDir.create({ intermediates: true, idempotent: true });
    }
    const extMatch = sourceUri.match(/\.([a-zA-Z0-9]+)(?:\?|$)/);
    const ext = extMatch ? extMatch[1].toLowerCase() : 'jpg';
    const fileName = `meal_${Date.now()}_${Math.floor(Math.random() * 1000)}.${ext}`;
    const srcFile = new File(sourceUri);
    const destFile = new File(mealsDir, fileName);
    srcFile.copy(destFile);
    return destFile.uri;
  } catch {
    return sourceUri;
  }
}

/**
 * 纯本地保存餐食照片（零服务器）：
 * - 授予相册权限时：直接写入手机专属相册（如 "16+8"），并直接引用相册原图 URI；
 *   若用户在手机系统相册中删除了原图，App 下次检查即可立即感知并标出“照片已被删除”。
 * - 未授予相册权限时：保存在本机 App 文档目录中。
 */
export async function saveMealPhotoWithDedicatedAlbum(
  sourceUri: string,
  albumName: string,
  enableDedicatedAlbum: boolean
): Promise<SavePhotoResult> {
  if (Platform.OS === 'web') {
    return { localUri: sourceUri, savedToAlbum: false };
  }

  if (enableDedicatedAlbum) {
    try {
      const granted = await requestMediaLibraryPermission();
      if (granted) {
        const cleanAlbumName = albumName.trim() || '16+8';
        const existingAlbum = await MediaLibrary.Album.get(cleanAlbumName);
        let asset: MediaLibrary.Asset | undefined;

        if (existingAlbum) {
          asset = await MediaLibrary.Asset.create(sourceUri, existingAlbum);
        } else {
          const createdAlbum = await MediaLibrary.Album.create(cleanAlbumName, [sourceUri], false);
          const assets = await createdAlbum.getAssets();
          asset = assets[assets.length - 1] ?? assets[0];
        }

        if (asset) {
          const albumUri = await asset.getUri();
          return {
            localUri: albumUri || sourceUri,
            savedToAlbum: true,
            albumAssetId: asset.id,
            albumName: cleanAlbumName,
          };
        }
      }
    } catch {
      // 权限受限或厂商相册异常时回退到本机 App 文档目录
    }
  }

  const localUri = persistToAppDocuments(sourceUri);
  return { localUri, savedToAlbum: false };
}

/**
 * 将生成的整页日历截图保存到手机专属相册（用于今日体重保存时联动归档或日历页手动保存）
 */
export async function saveSnapshotToDedicatedAlbum(
  snapshotUri: string,
  albumName: string
): Promise<SavePhotoResult> {
  return saveMealPhotoWithDedicatedAlbum(snapshotUri, albumName, true);
}

/**
 * 删除本机存储的餐食原图文件（纯本机操作，若为相册资产则尝试从相册删除或仅清本机沙盒）
 */
export async function removeLocalMealPhotoFile(meal: MealPhoto): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    if (meal.albumAssetId) {
      const asset = new MediaLibrary.Asset(meal.albumAssetId);
      await asset.delete();
      return;
    }
  } catch {
    // 若用户取消系统删除弹窗或无权删系统相册，忽略异常，仍保留 App 内已删除标记
  }

  try {
    if (meal.localUri.startsWith('file://')) {
      const f = new File(meal.localUri);
      if (f.exists) {
        f.delete();
      }
    }
  } catch {
    // 忽略文件清理异常
  }
}

/**
 * 检查单张餐食照片在用户手机上是否仍然存在（用于检测用户手动在系统相册删除照片）
 */
export async function checkMealPhotoAvailability(
  meal: MealPhoto
): Promise<{ exists: boolean; resolvedUri?: string }> {
  if (meal.deleted) {
    return { exists: false };
  }
  if (Platform.OS === 'web') {
    return { exists: Boolean(meal.localUri), resolvedUri: meal.localUri };
  }

  if (meal.albumAssetId) {
    try {
      const asset = new MediaLibrary.Asset(meal.albumAssetId);
      const uri = await asset.getUri();
      if (uri) {
        return { exists: true, resolvedUri: uri };
      }
      return { exists: false };
    } catch {
      return { exists: false };
    }
  }

  if (meal.localUri.startsWith('file://')) {
    try {
      const f = new File(meal.localUri);
      return { exists: f.exists, resolvedUri: f.exists ? meal.localUri : undefined };
    } catch {
      return { exists: false };
    }
  }

  return { exists: Boolean(meal.localUri), resolvedUri: meal.localUri };
}
