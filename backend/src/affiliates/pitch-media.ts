import type { CampaignPageContent } from '../campaign/page-content.js';

export const pitchAssetUrl = (associationId: string, assetId: string) =>
  `/api/creator/matches/${encodeURIComponent(associationId)}/assets/${encodeURIComponent(assetId)}`;

export function pitchMedia(content: CampaignPageContent) {
  const visuals = content.visuals.map(({ src, kind, title, alt, body }) => ({ src, kind, label: title ?? alt, caption: body }));
  if (content.workflowShot && !visuals.some(item => item.src === content.workflowShot!.src)) {
    visuals.push({ src: content.workflowShot.src, kind: 'image', label: 'Product in use', caption: null });
  }
  return { visuals, audio: content.interview.audio, transcript: content.interview.transcript };
}

