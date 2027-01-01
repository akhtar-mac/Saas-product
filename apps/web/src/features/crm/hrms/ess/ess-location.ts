/** Browser location helpers for employee attendance punches. */

/** Phone / Wi-Fi office punches land around 120–140 m. */
export const GOOD_ACCURACY_M = 150;

/**
 * City-level IP lookups report about 50 000 m. Region-level lookups report
 * about 200 000 m. Those are not usable attendance locations.
 */
export const MAX_USABLE_ACCURACY_M = 10_000;

export const LOCATION_WATCH_MS = 12_000;
export const LOCATION_RETRY_MS = 8_000;

export type BrowserFix =
  | { ok: true; lat: number; lng: number; accuracy: number | null }
  | {
      ok: false;
      denied: boolean;
      unusable: boolean;
      message: string;
      lat?: number;
      lng?: number;
      accuracy?: number | null;
    };

export interface LocationSample {
  lat: number;
  lng: number;
  accuracy: number | null;
}

export function isUsableAccuracy(accuracy: number | null | undefined): boolean {
  if (accuracy == null) return true;
  return Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= MAX_USABLE_ACCURACY_M;
}

export function pickBestSample(samples: LocationSample[]): LocationSample | null {
  if (!samples.length) return null;
  return samples.reduce((best, sample) => {
    const bestAcc = best.accuracy == null ? Number.POSITIVE_INFINITY : best.accuracy;
    const nextAcc = sample.accuracy == null ? Number.POSITIVE_INFINITY : sample.accuracy;
    return nextAcc < bestAcc ? sample : best;
  });
}

export function deniedLocationMessage(): string {
  return 'Location was not shared. You can still punch. This attendance will be saved without a location.';
}

export function exactLocationAskMessage(accuracy: number | null | undefined): string {
  const metres = accuracy == null ? 'unknown' : `${Math.round(accuracy)} m`;
  return `This browser only got a city-level location (accuracy ${metres}). Allow exact location for this site, turn on Windows Location and Wi-Fi, then get the exact location again.`;
}

export function coarseLocationMessage(accuracy: number | null | undefined): string {
  const metres = accuracy == null ? 'unknown' : `${Math.round(accuracy)} m`;
  return `Only a rough location is available (accuracy ${metres}). The city-level guess will not be saved as your location. You can punch from anywhere.`;
}

export interface OfficeNetworkHint {
  matched: boolean;
  branch_id: number | null;
  branch_name: string | null;
}

export interface CoarseLocationNotice {
  tone: 'ok' | 'wait' | 'error';
  title: string;
  detail: string;
  showCityGuess: boolean;
}

/** Staff-facing copy for a city-level reading. Exact location is requested first. */
export function coarseLocationNotice(input: {
  exactLocationAsked: boolean;
  officeNetwork?: OfficeNetworkHint | null;
  punchedViaOfficeNetwork?: boolean;
  accuracy?: number | null;
}): CoarseLocationNotice {
  return {
    tone: 'wait',
    title: 'Exact location unavailable',
    detail: coarseLocationMessage(input.accuracy),
    showCityGuess: false,
  };
}

/**
 * Location is only captured. Denied, missing, rough, or still-loading location
 * never blocks a punch.
 */
export function canSendPunch(
  _fix: BrowserFix | null,
  _opts: { exactLocationAsked?: boolean } = {}
): boolean {
  return true;
}

export function timeoutLocationMessage(): string {
  return 'Location was not available. You can still punch. This attendance will be saved without a location.';
}

export function classifySample(sample: LocationSample): BrowserFix {
  if (isUsableAccuracy(sample.accuracy)) {
    return { ok: true, lat: sample.lat, lng: sample.lng, accuracy: sample.accuracy };
  }
  return {
    ok: false,
    denied: false,
    unusable: true,
    lat: sample.lat,
    lng: sample.lng,
    accuracy: sample.accuracy,
    message: exactLocationAskMessage(sample.accuracy),
  };
}

function sampleFromPosition(pos: GeolocationPosition): LocationSample {
  return {
    lat: pos.coords.latitude,
    lng: pos.coords.longitude,
    accuracy: Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null,
  };
}

function watchBrowserLocation(
  geo: Geolocation,
  watchMs: number,
  highAccuracy: boolean
): Promise<BrowserFix> {
  return new Promise((resolve) => {
    const samples: LocationSample[] = [];
    let settled = false;
    let watchId: number | null = null;
    const finish = (result: BrowserFix) => {
      if (settled) return;
      settled = true;
      if (watchId != null) geo.clearWatch(watchId);
      window.clearTimeout(timer);
      resolve(result);
    };
    const finishFromSamples = () => {
      const best = pickBestSample(samples);
      if (!best) {
        finish({
          ok: false,
          denied: false,
          unusable: false,
          message: timeoutLocationMessage(),
        });
        return;
      }
      finish(classifySample(best));
    };
    const timer = window.setTimeout(finishFromSamples, watchMs);
    watchId = geo.watchPosition(
      (pos) => {
        const sample = sampleFromPosition(pos);
        samples.push(sample);
        if (sample.accuracy != null && sample.accuracy <= GOOD_ACCURACY_M) {
          finish(classifySample(sample));
        }
      },
      (err) => {
        if (samples.length) {
          finishFromSamples();
          return;
        }
        finish({
          ok: false,
          denied: err.code === err.PERMISSION_DENIED,
          unusable: false,
          message:
            err.code === err.PERMISSION_DENIED ? deniedLocationMessage() : timeoutLocationMessage(),
        });
      },
      { enableHighAccuracy: highAccuracy, timeout: watchMs, maximumAge: 0 }
    );
  });
}

/**
 * Watch for a short time and keep the most accurate reading. A single
 * getCurrentPosition call often returns the first cached IP guess.
 * If that first pass is only city-level, retry once for a better fix.
 */
export async function readBrowserLocation(
  geo: Geolocation | undefined = typeof navigator === 'undefined'
    ? undefined
    : navigator.geolocation,
  watchMs = LOCATION_WATCH_MS
): Promise<BrowserFix> {
  if (!geo) {
    return {
      ok: false,
      denied: true,
      unusable: false,
      message: 'This browser cannot share a location. You can still punch.',
    };
  }
  const first = await watchBrowserLocation(geo, watchMs, true);
  if (first.ok || first.denied) return first;
  const second = await watchBrowserLocation(geo, LOCATION_RETRY_MS, true);
  if (second.ok || second.denied) return second;
  if (!first.ok && first.unusable) return first;
  return second;
}
