// The "Enter coordinates" form: any latitude and longitude with a time zone.
import { CITIES } from '../data/cities';
import { coordinateName, parseCoordinate, type Place } from '../lib/place';
import { escapeHtml } from './format';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const option = (z: string) => `<option value="${escapeHtml(z)}">${escapeHtml(z.replace(/_/g, ' '))}</option>`;

/** Marks a field invalid and points it at the error message, or clears that. */
function setInvalid(input: HTMLInputElement, invalid: boolean): void {
  if (invalid) {
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', 'custom-error custom-hint');
  } else {
    input.removeAttribute('aria-invalid');
    input.setAttribute('aria-describedby', 'custom-hint');
  }
}

export interface CustomPlaceForm {
  /** Fills the form with a place, unless the visitor is editing it. */
  prefill(place: Place): void;
}

export function initCustomPlace(onPlace: (place: Place) => void): CustomPlaceForm {
  const form = $<HTMLFormElement>('custom-form');
  const latInput = $<HTMLInputElement>('lat-input');
  const lonInput = $<HTMLInputElement>('lon-input');
  const tzSelect = $<HTMLSelectElement>('tz-input');
  const error = $('custom-error');

  // The browser's own list of zones, plus UTC and the bundled cities' zones (some browsers list older names).
  const zones = [...new Set(['UTC', ...Intl.supportedValuesOf('timeZone'), ...CITIES.map((c) => c.tz)])];
  tzSelect.innerHTML = option('UTC') + zones.slice(1).toSorted().map(option).join('');

  const prefill = (place: Place) => {
    if (form.contains(document.activeElement)) return;
    latInput.value = place.lat.toFixed(2);
    lonInput.value = place.lon.toFixed(2);
    if (!zones.includes(place.tz)) {
      zones.push(place.tz);
      tzSelect.insertAdjacentHTML('beforeend', option(place.tz));
    }
    tzSelect.value = place.tz;
    setInvalid(latInput, false);
    setInvalid(lonInput, false);
    error.textContent = '';
  };

  for (const input of [latInput, lonInput]) {
    input.addEventListener('input', () => {
      if (input.getAttribute('aria-invalid')) setInvalid(input, false);
    });
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const lat = parseCoordinate(latInput.value, 90);
    const lon = parseCoordinate(lonInput.value, 180);
    setInvalid(latInput, lat === null);
    setInvalid(lonInput, lon === null);
    const problems = [
      lat === null ? 'Latitude must be a number from −90 to 90.' : '',
      lon === null ? 'Longitude must be a number from −180 to 180.' : '',
    ].filter(Boolean);
    error.textContent = problems.join(' ');
    if (lat === null || lon === null) {
      (lat === null ? latInput : lonInput).focus();
      return;
    }
    onPlace({ name: coordinateName(lat, lon), detail: '', lat, lon, tz: tzSelect.value, cityId: null });
  });

  return { prefill };
}
