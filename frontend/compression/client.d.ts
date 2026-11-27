export interface ImageSettings {
  preset?: 'strict' | 'compact' | 'exact' | 'manual' | 'custom';
  quality?: number;
  alphaQuality?: number;
  sharpYuv?: boolean;
  limits?: [number, number, number, number];
  effort?: number;
  maxEdge?: number;
  square?: boolean;
  maxBytes?: number;
}
export interface ImageResult {
  blob: Blob;
  width: number;
  height: number;
  frames: number;
}
export function compressImage(
  file: Blob,
  options?: ImageSettings,
  workerUrl?: string,
  localFallback?: (file: Blob, options: ImageSettings) => Promise<ImageResult>,
): Promise<ImageResult>;
export function uploadFileImage(file: File): Promise<File>;
export function prepareUploadFile(file: File): Promise<File>;
export function imageDataUrl(file: Blob, options?: ImageSettings): Promise<string>;
