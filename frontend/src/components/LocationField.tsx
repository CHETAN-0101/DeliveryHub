import { useEffect, useState } from 'react';
import { CheckCircle, MapPin, Search } from 'lucide-react';
import { locationError, parsePlaces, type LocationFields, type Place, type Stop } from '../lib/locations';
import './LocationField.css';

const endpoint = import.meta.env.VITE_PHOTON_URL || 'https://photon.komoot.io/api/';

interface Props {
  stop: Stop;
  fields: LocationFields;
  onChange: (change: Partial<LocationFields>) => void;
  error?: string;
  customer?: boolean;
}

export default function LocationField({ stop, fields, onChange, error, customer }: Props) {
  const label = stop === 'pickup' ? 'Pickup' : 'Drop-off';
  const address = fields[`${stop}Address`];
  const lat = fields[`${stop}Latitude`];
  const lon = fields[`${stop}Longitude`];
  const ready = !locationError(fields, stop);
  const [manual, setManual] = useState(false);
  const [searching, setSearching] = useState(false);
  const [places, setPlaces] = useState<Place[]>([]);
  const [message, setMessage] = useState('');
  const [active, setActive] = useState(0);
  const id = `input-${stop}-address`;
  const inputClass = customer ? 'cp-input' : 'input';
  const query = address.trim();

  useEffect(() => {
    if (!searching || manual || query.length < 3) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const url = new URL(endpoint, window.location.href);
        url.searchParams.set('q', query);
        url.searchParams.set('limit', '5');
        const response = await fetch(url, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
        });
        if (!response.ok) throw new Error('Search unavailable');
        const results = parsePlaces((await response.json()).features);
        if (controller.signal.aborted) return;
        setPlaces(results);
        setActive(0);
        setMessage(results.length ? '' : 'No matches. Try a nearby landmark, city or postal code.');
      } catch {
        if (!controller.signal.aborted) setMessage('Search unavailable. Try again or enter coordinates manually.');
      }
    }, 500);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [searching, manual, query, address]);

  function close() {
    setSearching(false);
    setPlaces([]);
    setMessage('');
  }

  function choose(place: Place) {
    close();
    onChange({
      [`${stop}Address`]: place.address,
      [`${stop}Latitude`]: String(place.lat),
      [`${stop}Longitude`]: String(place.lon),
    });
  }

  const map = ready ? `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=17/${lat}/${lon}` : '';
  return (
    <div className="location-field">
      <label className={customer ? 'cp-label' : 'input-label'} htmlFor={id}>{label} address</label>
      <div className="location-search">
        <Search size={16} aria-hidden />
        <input id={id} className={inputClass} type="text" autoComplete="off" required maxLength={500}
          placeholder="Street, landmark or building, city" value={address}
          role="combobox" aria-autocomplete="list" aria-expanded={!!places.length}
          aria-controls={id + '-choices'} aria-describedby={id + '-status'}
          aria-activedescendant={places.length ? id + '-' + active : undefined}
          onFocus={() => { if (!ready && !manual) setSearching(true); }}
          onBlur={close}
          onChange={e => {
            setPlaces([]);
            setMessage('');
            setSearching(!manual);
            onChange({
              [`${stop}Address`]: e.target.value,
              ...(!manual && { [`${stop}Latitude`]: '', [`${stop}Longitude`]: '' }),
            });
          }}
          onKeyDown={e => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'Escape') close();
            if (e.key === 'Enter' && !manual && !ready) {
              e.preventDefault();
              if (places[active]) choose(places[active]);
              else setSearching(true);
            }
            if (places.length && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
              e.preventDefault();
              setActive((active + (e.key === 'ArrowDown' ? 1 : -1) + places.length) % places.length);
            }
          }}
        />
      </div>
      <ul role="listbox" id={id + '-choices'} aria-label={label + ' suggestions'} hidden={!places.length}>
        {places.map((place, i) => (
          <li key={i} role="option" id={id + '-' + i} aria-selected={i === active}
            onMouseDown={e => e.preventDefault()} onClick={() => choose(place)}>
            <MapPin size={15} aria-hidden /><span>{place.address}</span>
          </li>
        ))}
      </ul>
      <div id={id + '-status'} role="status">
        {ready ? (
          <div className="location-pin">
            <CheckCircle size={15} aria-hidden />
            <span>{Number(lat).toFixed(6)}, {Number(lon).toFixed(6)}</span>
            <a href={map} target="_blank" rel="noreferrer">Check on map ↗</a>
          </div>
        ) : searching && query.length >= 3
          ? message || (places.length ? 'Select the matching address.' : 'Searching…')
          : error || (manual ? 'Enter the address and both coordinates.' : 'Select a result to set the pin automatically.')}
      </div>
      <div className="location-tools">
        <span>{!manual && <>Search via Photon · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a></>}</span>
        <button type="button" onClick={() => { close(); setManual(!manual); }}>
          {manual ? 'Search by address' : 'Enter coordinates manually'}
        </button>
      </div>
      {manual && <div className="location-pair">
        {(['Latitude', 'Longitude'] as const).map((axis, i) => (
          <label key={axis}>{axis}
            <input type="number" required className={inputClass} min={i ? -180 : -90} max={i ? 180 : 90}
              step="any" value={i ? lon : lat}
              onChange={e => onChange({ [`${stop}${axis}`]: e.target.value })} />
          </label>
        ))}
      </div>}
    </div>
  );
}
