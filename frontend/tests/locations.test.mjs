import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyLocations, locationError, locationPayload, parsePlaces } from '../src/lib/locations.ts';

test('GeoJSON longitude comes first, even when both numbers are valid latitudes', () => {
  const feature = {
    geometry: { coordinates: [77.2294928, 28.6129332] },
    properties: { name: 'India Gate', city: 'New Delhi', state: 'New Delhi', country: 'India' },
  };
  assert.deepEqual(parsePlaces([feature, feature]), [
    { address: 'India Gate, New Delhi, India', lat: 28.6129332, lon: 77.2294928 },
  ]);
});

test('omit incomplete results and invalid geographic points', () => {
  const properties = { name: 'Unknown' };
  assert.deepEqual(parsePlaces([
    {}, { properties }, { properties, geometry: { coordinates: [0, 91] } },
    { properties, geometry: { coordinates: [181, 0] } },
    { properties, geometry: { coordinates: [null, 0] } },
  ]), []);
});

test('a typed address alone cannot be submitted, but numeric zero is valid', () => {
  const fields = { ...emptyLocations, pickupAddress: 'Greenwich', pickupLatitude: '51.48' };
  assert.ok(locationError(fields, 'pickup'));
  fields.pickupLongitude = '0';
  assert.equal(locationError(fields, 'pickup'), undefined);
  assert.ok(locationError(fields, 'dropoff'));
  fields.pickupLatitude = '-91';
  assert.ok(locationError(fields, 'pickup'));
});

test('both pins are sent as numbers without display rounding', () => {
  assert.deepEqual(locationPayload({
    pickupAddress: ' Pickup ', pickupLatitude: '28.6129332', pickupLongitude: '77.2294928',
    dropoffAddress: 'Drop-off', dropoffLatitude: '-22.5', dropoffLongitude: '-45.3',
  }), {
    pickupAddress: 'Pickup', pickupLatitude: 28.6129332, pickupLongitude: 77.2294928,
    dropoffAddress: 'Drop-off', dropoffLatitude: -22.5, dropoffLongitude: -45.3,
  });
});
