// The backend is built independently of shared. Keep the upload format in sync with shared/src/affiliates/post-media.ts.
export const POST_FILE_TYPES = {
  png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif',
  mp4: 'video/mp4', mov: 'video/quicktime', mp3: 'audio/mpeg', m4a: 'audio/mp4',
  wav: 'audio/wav', pdf: 'application/pdf', txt: 'text/plain',
} as const;

export const POST_FILE_LIMIT = 25 * 1024 * 1024;
export type PostFileExtension = keyof typeof POST_FILE_TYPES;

export function postFileExtension(name: string): PostFileExtension | null {
  const ext = name.toLowerCase().split('.').pop();
  if (ext === 'jpeg') return 'jpg';
  return ext && Object.hasOwn(POST_FILE_TYPES, ext) ? ext as PostFileExtension : null;
}

export function postUploadRef(value: unknown) {
  if (typeof value !== 'string') return null;
  const match = /^\/api\/post-media\/([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})\/([a-f0-9]{64})\.([a-z0-9]+)$/.exec(value);
  const ext = match && postFileExtension(match[3]!);
  if (!match || !ext || ext !== match[3]) return null;
  return { associationId: match[1]!, hash: match[2]!, type: POST_FILE_TYPES[ext], key: value.slice(5) };
}

