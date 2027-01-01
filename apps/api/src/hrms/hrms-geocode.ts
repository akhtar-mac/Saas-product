/**
 * Reverse geocoding for GPS punch. The provider is chosen with
 * HRMS_GEOCODE_PROVIDER (none | nominatim | google). Google also needs
 * HRMS_GEOCODE_API_KEY. When nothing is configured, or the provider fails,
 * the address falls back to the raw coordinates. No keys live in this file.
 */
import { formatCoordinates } from './hrms-core.js';

export type GeocodeSource = 'provider' | 'coordinates';

export function geocodePlan(
  provider: string | undefined,
  apiKey: string | undefined
): 'none' | 'nominatim' | 'google' {
  const p = String(provider || 'none')
    .trim()
    .toLowerCase();
  if (p === 'nominatim' || p === 'openstreetmap') return 'nominatim';
  if ((p === 'google' || p === 'google_maps') && apiKey) return 'google';
  return 'none';
}

export async function reverseGeocode(
  lat: number,
  lng: number
): Promise<{ address: string; source: GeocodeSource }> {
  const fallback = { address: formatCoordinates(lat, lng), source: 'coordinates' as const };
  const plan = geocodePlan(process.env.HRMS_GEOCODE_PROVIDER, process.env.HRMS_GEOCODE_API_KEY);
  if (plan === 'none') return fallback;
  try {
    if (plan === 'nominatim') {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lng))}`;
      const res = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'WhiteLabelCRM-HRMS/1.0' },
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) return fallback;
      const data: any = await res.json();
      const name = String(data?.display_name || '').trim();
      return name ? { address: name.slice(0, 300), source: 'provider' } : fallback;
    }
    const key = process.env.HRMS_GEOCODE_API_KEY || '';
    const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${encodeURIComponent(`${lat},${lng}`)}&key=${encodeURIComponent(key)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return fallback;
    const data: any = await res.json();
    const name = String(data?.results?.[0]?.formatted_address || '').trim();
    return name ? { address: name.slice(0, 300), source: 'provider' } : fallback;
  } catch {
    return fallback;
  }
}
