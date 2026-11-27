export function isSpotifyShow(link?: string | null) {
  return /^(?:https?:\/\/)?open\.spotify\.com\/(?:intl-[a-z-]+\/)?show\/[a-z0-9]{22}\/?(?:[?#]\S*)?$/i.test(link?.trim() ?? '');
}

export function spotifyListenerLabel(link?: string | null, audience?: string | null) {
  if (!isSpotifyShow(link)) return null;
  const interval = /\b(daily|weekly|monthly|annual)\s+(?:Spotify\s+)?listeners?\b/i.exec(audience ?? '')?.[1];
  return interval ? 'Spotify ' + interval.toLowerCase() + ' listeners' : 'Spotify listeners';
}
