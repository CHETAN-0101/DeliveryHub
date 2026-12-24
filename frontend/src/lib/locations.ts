export type Stop = 'pickup' | 'dropoff';
export type LocationFields = Record<`${Stop}${'Address' | 'Latitude' | 'Longitude'}`, string>;
export const emptyLocations: LocationFields = {
  pickupAddress: '', pickupLatitude: '', pickupLongitude: '',
  dropoffAddress: '', dropoffLatitude: '', dropoffLongitude: '',
};

export function locationError(fields: LocationFields, stop: Stop) {
  const address = fields[`${stop}Address`].trim();
  const lat = fields[`${stop}Latitude`];
  const lon = fields[`${stop}Longitude`];
  if (!address || address.length > 500) return 'Enter an address of up to 500 characters.';
  if (!lat.trim() || !lon.trim()) return 'Choose a suggestion or enter coordinates manually.';
  if (!(Math.abs(Number(lat)) <= 90 && Math.abs(Number(lon)) <= 180)) {
    return 'Latitude must be between −90 and 90 and longitude between −180 and 180.';
  }
}

export function locationPayload(fields: LocationFields) {
  return {
    pickupAddress: fields.pickupAddress.trim(),
    pickupLatitude: Number(fields.pickupLatitude),
    pickupLongitude: Number(fields.pickupLongitude),
    dropoffAddress: fields.dropoffAddress.trim(),
    dropoffLatitude: Number(fields.dropoffLatitude),
    dropoffLongitude: Number(fields.dropoffLongitude),
  };
}

export interface Place { address: string; lat: number; lon: number }

interface Feature {
  geometry?: { coordinates?: number[] };
  properties?: Record<string, string>;
}

export function parsePlaces(features: Feature[]): Place[] {
  const results: Place[] = [];
  for (const feature of features) {
    const [lon, lat] = feature?.geometry?.coordinates ?? [];
    const p = feature?.properties;
    if (!p || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    const street = [p.housenumber, p.street].filter(Boolean).join(' ');
    const parts = [p.name, street, p.locality, p.district, p.city || p.county, p.state, p.postcode, p.country];
    const address = [...new Set(parts.filter(Boolean))].join(', ');
    if (address && address.length <= 500 && !results.some(r => r.address === address && r.lat === lat && r.lon === lon)) {
      results.push({ address, lat, lon });
    }
  }
  return results;
}
