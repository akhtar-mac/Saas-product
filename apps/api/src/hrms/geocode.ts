/**
 * Reverse geocoding for attendance punches.
 * Provider is chosen with HR_GEOCODE_PROVIDER (none | nominatim | google | custom).
 * Any failure, timeout or unconfigured provider returns the coordinates.
 * The punch is never rejected because an address lookup failed.
 */
export interface GeocodeResult {
  address: string;
  fallback: boolean;
  provider: string;
}

export function coordinateAddress(lat: number, lng: number): string {
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

export function parseNominatim(json: unknown): string | null {
  const name = (json as { display_name?: unknown } | null)?.display_name;
  return typeof name === 'string' && name.trim() ? name.trim().slice(0, 500) : null;
}

export function parseGoogleGeocode(json: unknown): string | null {
  const results = (json as { results?: { formatted_address?: unknown }[] } | null)?.results;
  const name = results?.[0]?.formatted_address;
  return typeof name === 'string' && name.trim() ? name.trim().slice(0, 500) : null;
}

export function geocodeProvider(): string {
  const p = (process.env.HR_GEOCODE_PROVIDER || 'none').trim().toLowerCase();
  if (p === 'nominatim' || p === 'google' || p === 'custom') return p;
  return 'none';
}

export async function reverseGeocode(
  lat: number,
  lng: number,
  opts: {
    provider?: string;
    apiKey?: string;
    urlTemplate?: string;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
  } = {}
): Promise<GeocodeResult> {
  const fallback: GeocodeResult = {
    address: coordinateAddress(lat, lng),
    fallback: true,
    provider: 'none',
  };
  const provider = (opts.provider ?? geocodeProvider()).toLowerCase();
  if (provider === 'none' || provider === '') return fallback;
  const fetchImpl = opts.fetchImpl ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 2500;
  const key = opts.apiKey ?? process.env.HR_GEOCODE_API_KEY ?? '';
  let url = '';
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (provider === 'nominatim') {
    url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lng))}`;
    headers['User-Agent'] = process.env.HR_GEOCODE_USER_AGENT || 'EtaxwalaHRMS/1.0 (attendance)';
  } else if (provider === 'google') {
    if (!key) return fallback;
    url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${encodeURIComponent(`${lat},${lng}`)}&key=${encodeURIComponent(key)}`;
  } else if (provider === 'custom') {
    const tpl = opts.urlTemplate ?? process.env.HR_GEOCODE_URL ?? '';
    if (!tpl) return fallback;
    url = tpl
      .replaceAll('{lat}', encodeURIComponent(String(lat)))
      .replaceAll('{lng}', encodeURIComponent(String(lng)))
      .replaceAll('{key}', encodeURIComponent(key));
  } else {
    return fallback;
  }
  try {
    const res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return { ...fallback, provider };
    const json = await res.json();
    const address =
      provider === 'google'
        ? parseGoogleGeocode(json)
        : provider === 'nominatim'
          ? parseNominatim(json)
          : parseNominatim(json) || parseGoogleGeocode(json);
    if (!address) return { ...fallback, provider };
    return { address, fallback: false, provider };
  } catch {
    return { ...fallback, provider };
  }
}
