import React, { useEffect, useRef, useState, useCallback } from 'react';
import { MapPin, Search, Navigation, Check, AlertCircle, Loader2 } from 'lucide-react';
import { loadGoogleMaps } from '../utils/googleMapsLoader.js';
import { apiRequest } from '../api/client.js';

const PIN_REGEX = /^\d{6}$/;

/**
 * Extracts structured address fields (including postal_code) from a Google Maps
 * GeocoderResult or PlaceResult.
 *
 * @param {object} result - Google Maps GeocoderResult / PlaceResult
 * @returns {{ pinCode: string, country: string, state: string, city: string, locality: string, formattedAddress: string, placeId: string }}
 */
export function parseGoogleAddressResult(result) {
  const components = result?.address_components || [];
  const findComponent = (...types) => {
    for (const type of types) {
      const found = components.find((c) => Array.isArray(c.types) && c.types.includes(type));
      if (found) return found.long_name || found.short_name || '';
    }
    return '';
  };

  const rawPostal = findComponent('postal_code').replace(/\D/g, '');

  return {
    pinCode: PIN_REGEX.test(rawPostal) ? rawPostal : '',
    country: findComponent('country'),
    state: findComponent('administrative_area_level_1'),
    city: findComponent('locality', 'administrative_area_level_2', 'postal_town'),
    locality: findComponent('sublocality_level_1', 'sublocality', 'neighborhood', 'route'),
    formattedAddress: result?.formatted_address || '',
    placeId: result?.place_id || '',
  };
}

/**
 * Reusable PIN-code-first & Google Maps interactive location picker
 * shared across Create Community and Edit Community.
 */
export function CommunityLocationPicker({
  value,
  onChange,
  autoDetectOnMount = false,
  fieldErrors = {},
  onClearFieldError,
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerInstanceRef = useRef(null);
  const geocoderRef = useRef(null);
  const searchInputRef = useRef(null);
  const hasUserInteractedRef = useRef(false);
  const lastLookedUpPinRef = useRef(value?.pinCode || '');
  const valueRef = useRef(value);
  valueRef.current = value;

  const [mapsReady, setMapsReady] = useState(false);
  const [useEmbedFallback, setUseEmbedFallback] = useState(
    !import.meta.env.VITE_GOOGLE_MAPS_API_KEY,
  );
  const [geoStatus, setGeoStatus] = useState('');
  const [geoError, setGeoError] = useState('');
  const [pinError, setPinError] = useState('');
  const [lookingUpPin, setLookingUpPin] = useState(false);
  const [pinLookupSucceeded, setPinLookupSucceeded] = useState(false);
  const [availableLocalities, setAvailableLocalities] = useState([]);
  const [detectingGps, setDetectingGps] = useState(false);
  const [reversing, setReversing] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState([]);

  const coords = value?.coordinates || [77.59, 12.97];
  const currentLng = Number(coords[0]) || 77.59;
  const currentLat = Number(coords[1]) || 12.97;

  const updateLocationValue = useCallback(
    (patch) => {
      const latest = valueRef.current;
      onChange({
        ...latest,
        ...patch,
      });
    },
    [onChange],
  );

  const syncMapPosition = useCallback((lat, lng, zoom) => {
    const pos = { lat, lng };
    if (markerInstanceRef.current) {
      markerInstanceRef.current.setPosition(pos);
    }
    if (mapInstanceRef.current) {
      mapInstanceRef.current.panTo(pos);
      if (zoom) mapInstanceRef.current.setZoom(zoom);
    }
  }, []);

  const geocodeAddressWithGoogle = useCallback(async (addressText) => {
    if (!geocoderRef.current || !addressText) return null;
    return new Promise((resolve) => {
      geocoderRef.current.geocode({ address: addressText }, (results, status) => {
        if (status === 'OK' && results && results.length > 0) {
          const loc = results[0].geometry?.location;
          if (loc) {
            resolve({
              lat: Number(loc.lat().toFixed(6)),
              lng: Number(loc.lng().toFixed(6)),
              placeId: results[0].place_id || '',
              formattedAddress: results[0].formatted_address || '',
            });
            return;
          }
        }
        resolve(null);
      });
    });
  }, []);

  const lookupPinCode = useCallback(
    async (pin, { centerMap = true, isAutoDetect = false } = {}) => {
      if (!PIN_REGEX.test(pin)) return false;
      if (isAutoDetect && (hasUserInteractedRef.current || valueRef.current?.confirmed)) {
        return false;
      }

      lastLookedUpPinRef.current = pin;
      setLookingUpPin(true);
      setPinError('');
      setGeoError('');

      try {
        const data = await apiRequest(`/locations/pincode/${pin}`);
        if (isAutoDetect && (hasUserInteractedRef.current || valueRef.current?.confirmed)) {
          return false;
        }

        const localities = Array.isArray(data.localities) ? data.localities : [];
        setAvailableLocalities(localities);
        setPinLookupSucceeded(true);

        const existingLocality = valueRef.current?.locality;
        const selectedLocality = localities.includes(existingLocality)
          ? existingLocality
          : localities[0] || existingLocality || '';

        let nextCoords = valueRef.current?.coordinates || [77.59, 12.97];
        let nextPlaceId = valueRef.current?.placeId || '';
        let nextFormatted = [selectedLocality, data.city, data.state, data.country, pin]
          .filter(Boolean)
          .join(', ');

        if (centerMap) {
          const googleGeo = await geocodeAddressWithGoogle(
            `${pin}, ${data.city}, ${data.state}, ${data.country}`,
          );
          if (googleGeo) {
            nextCoords = [googleGeo.lng, googleGeo.lat];
            nextPlaceId = googleGeo.placeId || nextPlaceId;
            nextFormatted = googleGeo.formattedAddress || nextFormatted;
            syncMapPosition(googleGeo.lat, googleGeo.lng, 14);
          } else if (data.coordinates) {
            nextCoords = [
              Number(Number(data.coordinates.lng).toFixed(6)),
              Number(Number(data.coordinates.lat).toFixed(6)),
            ];
            syncMapPosition(nextCoords[1], nextCoords[0], 14);
          }
        }

        updateLocationValue({
          pinCode: pin,
          country: data.country || 'India',
          state: data.state || '',
          city: data.city || '',
          locality: selectedLocality,
          formattedAddress: nextFormatted,
          placeId: nextPlaceId,
          coordinates: nextCoords,
          confirmed: false,
        });

        setGeoStatus(`PIN code ${pin} resolved to ${data.city}, ${data.state}.`);
        if (onClearFieldError) {
          onClearFieldError('pinCode');
          onClearFieldError('city');
          onClearFieldError('location');
        }
        return true;
      } catch (err) {
        setPinLookupSucceeded(false);
        setAvailableLocalities([]);
        setPinError(
          err?.message ||
            `Could not find PIN code ${pin}. You can select your location manually on the map.`,
        );
        return false;
      } finally {
        setLookingUpPin(false);
      }
    },
    [geocodeAddressWithGoogle, onClearFieldError, syncMapPosition, updateLocationValue],
  );

  const reverseGeocodeCoords = useCallback(
    async (lat, lng, { isAutoDetect = false } = {}) => {
      if (isAutoDetect && (hasUserInteractedRef.current || valueRef.current?.confirmed)) return;
      setReversing(true);
      setGeoError('');

      try {
        // 1. Prefer Google Maps Geocoder when JS API is loaded
        if (geocoderRef.current) {
          const response = await new Promise((resolve) => {
            geocoderRef.current.geocode({ location: { lat, lng } }, (results, status) => {
              if (status === 'OK' && results && results.length > 0) {
                resolve(results[0]);
              } else {
                resolve(null);
              }
            });
          });

          if (isAutoDetect && (hasUserInteractedRef.current || valueRef.current?.confirmed)) return;

          if (response) {
            const parsed = parseGoogleAddressResult(response);
            const nextCoords = [Number(lng.toFixed(6)), Number(lat.toFixed(6))];

            // If marker moved into a different valid 6-digit PIN code, resolve via PIN dataset
            if (parsed.pinCode && parsed.pinCode !== valueRef.current?.pinCode) {
              updateLocationValue({
                pinCode: parsed.pinCode,
                country: parsed.country || valueRef.current.country,
                state: parsed.state || valueRef.current.state,
                city: parsed.city || valueRef.current.city,
                locality: parsed.locality || valueRef.current.locality,
                formattedAddress: parsed.formattedAddress,
                placeId: parsed.placeId,
                coordinates: nextCoords,
                confirmed: false,
              });
              await lookupPinCode(parsed.pinCode, { centerMap: false, isAutoDetect });
              updateLocationValue({
                coordinates: nextCoords,
                formattedAddress: parsed.formattedAddress || valueRef.current.formattedAddress,
                placeId: parsed.placeId || valueRef.current.placeId,
                confirmed: false,
              });
              return;
            }

            updateLocationValue({
              pinCode: parsed.pinCode || valueRef.current.pinCode,
              country: parsed.country || valueRef.current.country,
              state: parsed.state || valueRef.current.state,
              city: parsed.city || valueRef.current.city,
              locality: parsed.locality || valueRef.current.locality,
              formattedAddress: parsed.formattedAddress,
              placeId: parsed.placeId,
              coordinates: nextCoords,
              confirmed: false,
            });
            if (parsed.city && onClearFieldError) onClearFieldError('city');
            if (onClearFieldError) onClearFieldError('location');
            return;
          }
        }

        // 2. Fallback to backend /locations/reverse endpoint
        const rev = await apiRequest(
          `/locations/reverse?lat=${lat.toFixed(6)}&lng=${lng.toFixed(6)}`,
        );
        if (isAutoDetect && (hasUserInteractedRef.current || valueRef.current?.confirmed)) return;

        updateLocationValue({
          city: rev.city && rev.city !== 'Unknown' ? rev.city : valueRef.current.city,
          formattedAddress: rev.label || valueRef.current.formattedAddress,
          placeId: '',
          coordinates: [Number(lng.toFixed(6)), Number(lat.toFixed(6))],
          confirmed: false,
        });
        if (rev.city && onClearFieldError) onClearFieldError('city');
        if (onClearFieldError) onClearFieldError('location');
      } catch {
        updateLocationValue({
          coordinates: [Number(lng.toFixed(6)), Number(lat.toFixed(6))],
          confirmed: false,
        });
      } finally {
        setReversing(false);
      }
    },
    [lookupPinCode, onClearFieldError, updateLocationValue],
  );

  const detectGpsLocation = useCallback(
    ({ isAuto = false } = {}) => {
      if (!('geolocation' in navigator)) {
        setGeoError('Geolocation is not supported by your browser. Enter a PIN code or search.');
        return;
      }

      if (!isAuto) {
        hasUserInteractedRef.current = true;
      }

      setDetectingGps(true);
      setGeoError('');
      setGeoStatus('Detecting your location...');

      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          setDetectingGps(false);
          if (isAuto && (hasUserInteractedRef.current || valueRef.current?.confirmed)) return;

          const lat = Number(pos.coords.latitude.toFixed(6));
          const lng = Number(pos.coords.longitude.toFixed(6));
          syncMapPosition(lat, lng, 15);
          setGeoStatus('Location detected via GPS.');
          await reverseGeocodeCoords(lat, lng, { isAutoDetect: isAuto });
        },
        () => {
          setDetectingGps(false);
          setGeoStatus('');
          setGeoError('Location permission denied. Enter a 6-digit PIN code or search on the map.');
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
      );
    },
    [reverseGeocodeCoords, syncMapPosition],
  );

  // Initialize Google Map + Draggable Marker + Places Autocomplete
  useEffect(() => {
    let cancelled = false;
    const listeners = [];

    async function initMap() {
      const maps = await loadGoogleMaps();
      if (cancelled || !mapContainerRef.current) return;

      if (!maps) {
        setUseEmbedFallback(true);
        setMapsReady(false);
        return;
      }

      setUseEmbedFallback(false);
      const startPos = { lat: currentLat, lng: currentLng };
      const map = new maps.Map(mapContainerRef.current, {
        center: startPos,
        zoom: 14,
        mapTypeControl: false,
        streetViewControl: false,
        zoomControl: true,
        fullscreenControl: true,
      });

      const marker = new maps.Marker({
        position: startPos,
        map,
        draggable: true,
        title: 'Drag to adjust community location',
      });

      geocoderRef.current = new maps.Geocoder();
      mapInstanceRef.current = map;
      markerInstanceRef.current = marker;
      setMapsReady(true);

      listeners.push(
        marker.addListener('dragend', () => {
          const pos = marker.getPosition();
          if (!pos) return;
          hasUserInteractedRef.current = true;
          setGeoStatus('Pin moved. Updating PIN code & address...');
          reverseGeocodeCoords(pos.lat(), pos.lng());
        }),
      );

      listeners.push(
        map.addListener('click', (e) => {
          if (!e.latLng) return;
          hasUserInteractedRef.current = true;
          marker.setPosition(e.latLng);
          map.panTo(e.latLng);
          setGeoStatus('Pin moved. Updating PIN code & address...');
          reverseGeocodeCoords(e.latLng.lat(), e.latLng.lng());
        }),
      );

      if (maps.places?.Autocomplete && searchInputRef.current) {
        const autocomplete = new maps.places.Autocomplete(searchInputRef.current, {
          fields: ['address_components', 'formatted_address', 'geometry', 'place_id', 'name'],
        });
        listeners.push(
          autocomplete.addListener('place_changed', async () => {
            const place = autocomplete.getPlace();
            const loc = place?.geometry?.location;
            if (!loc) return;
            hasUserInteractedRef.current = true;
            const lat = Number(loc.lat().toFixed(6));
            const lng = Number(loc.lng().toFixed(6));
            syncMapPosition(lat, lng, 15);
            const parsed = parseGoogleAddressResult(place);
            updateLocationValue({
              pinCode: parsed.pinCode || valueRef.current.pinCode,
              country: parsed.country || valueRef.current.country,
              state: parsed.state || valueRef.current.state,
              city: parsed.city || valueRef.current.city,
              locality: parsed.locality || valueRef.current.locality,
              formattedAddress: parsed.formattedAddress || place.name || '',
              placeId: parsed.placeId || '',
              coordinates: [lng, lat],
              confirmed: false,
            });
            if (parsed.pinCode && parsed.pinCode !== lastLookedUpPinRef.current) {
              await lookupPinCode(parsed.pinCode, { centerMap: false });
              updateLocationValue({
                coordinates: [lng, lat],
                formattedAddress: parsed.formattedAddress || place.name || '',
                placeId: parsed.placeId || '',
                confirmed: false,
              });
            }
            if (parsed.city && onClearFieldError) onClearFieldError('city');
            if (onClearFieldError) onClearFieldError('location');
            setSearchResults([]);
            setGeoStatus('Address selected from search.');
          }),
        );
      }
    }

    initMap();

    return () => {
      cancelled = true;
      for (const listener of listeners) {
        listener?.remove?.();
      }
    };
    // Initialize map once; subsequent coordinate updates use syncMapPosition
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep map/marker in sync when external coordinates change (e.g., Edit hydration)
  useEffect(() => {
    if (mapsReady) {
      syncMapPosition(currentLat, currentLng);
    }
  }, [currentLat, currentLng, mapsReady, syncMapPosition]);

  // Automatic GPS detection on Create Community mount (never overwrites confirmed location)
  useEffect(() => {
    if (autoDetectOnMount && !value?.confirmed && !hasUserInteractedRef.current) {
      detectGpsLocation({ isAuto: true });
    }
    // Run only once on mount when autoDetectOnMount is true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePinInputChange = (e) => {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
    hasUserInteractedRef.current = true;
    setPinError('');

    if (digits.length < 6) {
      setPinLookupSucceeded(false);
      setAvailableLocalities([]);
    }

    updateLocationValue({
      pinCode: digits,
      confirmed: false,
    });

    if (onClearFieldError) {
      onClearFieldError('pinCode');
      onClearFieldError('location');
    }

    if (PIN_REGEX.test(digits) && digits !== lastLookedUpPinRef.current) {
      lookupPinCode(digits, { centerMap: true });
    }
  };

  const handleAddressSearch = async (e) => {
    e?.preventDefault?.();
    const q = searchQuery.trim();
    if (q.length < 2) return;

    setSearching(true);
    setGeoError('');
    setSearchResults([]);

    try {
      if (geocoderRef.current) {
        const results = await new Promise((resolve) => {
          geocoderRef.current.geocode({ address: q }, (res, status) => {
            if (status === 'OK' && Array.isArray(res)) {
              resolve(res.slice(0, 5));
            } else {
              resolve([]);
            }
          });
        });

        if (results.length > 0) {
          setSearchResults(
            results.map((r) => ({
              label: r.formatted_address,
              lat: r.geometry.location.lat(),
              lng: r.geometry.location.lng(),
              placeId: r.place_id || '',
              parsed: parseGoogleAddressResult(r),
            })),
          );
          setSearching(false);
          return;
        }
      }

      const data = await apiRequest(`/locations/search?q=${encodeURIComponent(q)}`);
      setSearchResults(
        (data.results || []).map((item) => ({
          label: item.label,
          lat: item.lat,
          lng: item.lng,
          city: item.city,
          placeId: '',
          parsed: null,
        })),
      );
    } catch {
      setGeoError('Could not search for this address. Try another query or click on the map.');
    } finally {
      setSearching(false);
    }
  };

  const handleSelectSearchResult = async (item) => {
    hasUserInteractedRef.current = true;
    const lat = Number(Number(item.lat).toFixed(6));
    const lng = Number(Number(item.lng).toFixed(6));
    syncMapPosition(lat, lng, 15);
    setSearchResults([]);
    setSearchQuery(item.label || '');

    if (item.parsed) {
      updateLocationValue({
        pinCode: item.parsed.pinCode || value.pinCode,
        country: item.parsed.country || value.country,
        state: item.parsed.state || value.state,
        city: item.parsed.city || value.city,
        locality: item.parsed.locality || value.locality,
        formattedAddress: item.parsed.formattedAddress || item.label || '',
        placeId: item.placeId || '',
        coordinates: [lng, lat],
        confirmed: false,
      });
      if (item.parsed.pinCode && item.parsed.pinCode !== lastLookedUpPinRef.current) {
        await lookupPinCode(item.parsed.pinCode, { centerMap: false });
        updateLocationValue({
          coordinates: [lng, lat],
          formattedAddress: item.parsed.formattedAddress || item.label || '',
          placeId: item.placeId || '',
          confirmed: false,
        });
      }
    } else {
      updateLocationValue({
        city: item.city && item.city !== 'Unknown' ? item.city : value.city,
        formattedAddress: item.label || '',
        placeId: '',
        coordinates: [lng, lat],
        confirmed: false,
      });
      await reverseGeocodeCoords(lat, lng);
    }

    if (onClearFieldError) {
      onClearFieldError('city');
      onClearFieldError('location');
    }
  };

  const handleFieldChange = (field, nextVal) => {
    hasUserInteractedRef.current = true;
    updateLocationValue({
      [field]: nextVal,
      confirmed: false,
    });
    if (onClearFieldError) {
      onClearFieldError(field);
      onClearFieldError('location');
    }
  };

  const handleConfirmLocation = () => {
    if (!PIN_REGEX.test(value.pinCode || '')) {
      setPinError('Please enter a valid 6-digit PIN code before confirming.');
      return;
    }
    hasUserInteractedRef.current = true;
    const fallbackAddress = [value.locality, value.city, value.state, value.country, value.pinCode]
      .filter(Boolean)
      .join(', ');
    updateLocationValue({
      formattedAddress: value.formattedAddress || fallbackAddress,
      confirmed: true,
    });
    if (onClearFieldError) onClearFieldError('location');
  };

  const displayAddress =
    value.formattedAddress ||
    [value.locality, value.city, value.state, value.country, value.pinCode]
      .filter(Boolean)
      .join(', ') ||
    'No address selected yet';

  const pinValid = PIN_REGEX.test(value.pinCode || '');
  const canConfirm = pinValid && Boolean(value.city?.trim() && value.city.trim().length >= 2);

  return (
    <div className="space-y-4">
      {/* Header + Detect My Location button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-neutral-500">
          Location Details
        </span>
        <button
          type="button"
          onClick={() => detectGpsLocation({ isAuto: false })}
          disabled={detectingGps}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-neutral-300 hover:border-black bg-white text-xs font-bold text-black transition disabled:opacity-50"
        >
          {detectingGps ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Navigation className="w-3.5 h-3.5" />
          )}
          <span>{detectingGps ? 'Detecting...' : 'Detect My Location'}</span>
        </button>
      </div>

      {/* 1. PIN Code (Full-width, First) */}
      <div>
        <label
          htmlFor="community-pincode"
          className="block text-xs font-bold text-neutral-800 mb-1.5"
        >
          PIN Code <span className="text-red-500">*</span>
        </label>
        <div className="relative">
          <input
            id="community-pincode"
            type="text"
            inputMode="numeric"
            pattern="\d{6}"
            maxLength={6}
            required
            value={value.pinCode || ''}
            onChange={handlePinInputChange}
            placeholder="Enter 6-digit Indian PIN code (e.g., 302017)"
            className={`w-full px-3.5 py-2.5 bg-neutral-50 focus:bg-white border rounded-xl text-sm outline-none transition pr-10 ${
              fieldErrors.pinCode || pinError
                ? 'border-red-400 focus:border-red-500'
                : 'border-neutral-200 focus:border-black'
            }`}
          />
          {lookingUpPin && (
            <Loader2 className="w-4 h-4 animate-spin text-neutral-500 absolute right-3.5 top-1/2 -translate-y-1/2" />
          )}
        </div>
        {(fieldErrors.pinCode || pinError) && (
          <p className="text-xs text-red-600 mt-1 font-medium">{fieldErrors.pinCode || pinError}</p>
        )}
      </div>

      {/* 2. Country, State and City in a single horizontal row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label
            htmlFor="community-country"
            className="block text-xs font-bold text-neutral-800 mb-1.5"
          >
            Country
          </label>
          <input
            id="community-country"
            type="text"
            maxLength={80}
            readOnly={pinLookupSucceeded}
            value={value.country || ''}
            onChange={(e) => handleFieldChange('country', e.target.value)}
            placeholder="e.g., India"
            className={`w-full px-3.5 py-2.5 border border-neutral-200 rounded-xl text-sm outline-none transition ${
              pinLookupSucceeded
                ? 'bg-neutral-100 text-neutral-700 cursor-not-allowed'
                : 'bg-neutral-50 focus:bg-white focus:border-black'
            }`}
          />
        </div>

        <div>
          <label
            htmlFor="community-state"
            className="block text-xs font-bold text-neutral-800 mb-1.5"
          >
            State
          </label>
          <input
            id="community-state"
            type="text"
            maxLength={80}
            readOnly={pinLookupSucceeded}
            value={value.state || ''}
            onChange={(e) => handleFieldChange('state', e.target.value)}
            placeholder="e.g., Rajasthan"
            className={`w-full px-3.5 py-2.5 border border-neutral-200 rounded-xl text-sm outline-none transition ${
              pinLookupSucceeded
                ? 'bg-neutral-100 text-neutral-700 cursor-not-allowed'
                : 'bg-neutral-50 focus:bg-white focus:border-black'
            }`}
          />
        </div>

        <div>
          <label
            htmlFor="community-city"
            className="block text-xs font-bold text-neutral-800 mb-1.5"
          >
            City <span className="text-red-500">*</span>
          </label>
          <input
            id="community-city"
            type="text"
            required
            minLength={2}
            maxLength={50}
            readOnly={pinLookupSucceeded}
            value={value.city || ''}
            onChange={(e) => handleFieldChange('city', e.target.value)}
            placeholder="e.g., Jaipur"
            className={`w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none transition ${
              pinLookupSucceeded
                ? 'bg-neutral-100 text-neutral-700 border-neutral-200 cursor-not-allowed'
                : fieldErrors.city
                  ? 'bg-neutral-50 border-red-400 focus:border-red-500'
                  : 'bg-neutral-50 focus:bg-white border-neutral-200 focus:border-black'
            }`}
          />
          {fieldErrors.city && (
            <p className="text-xs text-red-600 mt-1 font-medium">{fieldErrors.city}</p>
          )}
        </div>
      </div>

      {/* 3. Area / Locality below */}
      <div>
        <label
          htmlFor="community-locality"
          className="block text-xs font-bold text-neutral-800 mb-1.5"
        >
          Area / Locality
        </label>
        {availableLocalities.length > 1 ? (
          <select
            id="community-locality"
            value={value.locality || ''}
            onChange={(e) => handleFieldChange('locality', e.target.value)}
            className="w-full px-3.5 py-2.5 bg-neutral-50 focus:bg-white border border-neutral-200 focus:border-black rounded-xl text-sm outline-none transition"
          >
            {availableLocalities.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>
        ) : (
          <input
            id="community-locality"
            type="text"
            maxLength={100}
            value={value.locality || ''}
            onChange={(e) => handleFieldChange('locality', e.target.value)}
            placeholder="e.g., Malviya Nagar"
            className="w-full px-3.5 py-2.5 bg-neutral-50 focus:bg-white border border-neutral-200 focus:border-black rounded-xl text-sm outline-none transition"
          />
        )}
      </div>

      {/* Address Search Bar */}
      <div className="relative space-y-1.5">
        <label htmlFor="community-map-search" className="block text-xs font-bold text-neutral-800">
          Search Address or Place
        </label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="community-map-search"
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddressSearch(e);
                }
              }}
              placeholder="Search neighborhood, landmark, or street..."
              className="w-full pl-9 pr-3.5 py-2.5 bg-neutral-50 focus:bg-white border border-neutral-200 focus:border-black rounded-xl text-sm outline-none transition"
            />
          </div>
          <button
            type="button"
            onClick={handleAddressSearch}
            disabled={searching || searchQuery.trim().length < 2}
            className="px-4 py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-bold transition disabled:opacity-40 shrink-0"
          >
            {searching ? 'Searching...' : 'Search'}
          </button>
        </div>

        {searchResults.length > 0 && (
          <ul className="absolute z-20 left-0 right-0 mt-1 bg-white border border-neutral-200 rounded-xl shadow-lg max-h-52 overflow-y-auto divide-y divide-neutral-100">
            {searchResults.map((res, idx) => (
              <li key={`${res.lat}-${res.lng}-${idx}`}>
                <button
                  type="button"
                  onClick={() => handleSelectSearchResult(res)}
                  className="w-full text-left px-3.5 py-2.5 text-xs text-neutral-800 hover:bg-neutral-50 flex items-start gap-2 transition"
                >
                  <MapPin className="w-3.5 h-3.5 text-neutral-500 mt-0.5 shrink-0" />
                  <span>{res.label}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Status / Error Banner */}
      {geoStatus && (
        <p className="text-[11px] text-neutral-600 flex items-center gap-1.5">
          {(reversing || lookingUpPin) && <Loader2 className="w-3 h-3 animate-spin" />}
          <span>{geoStatus}</span>
        </p>
      )}
      {geoError && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{geoError}</span>
        </p>
      )}

      {/* Interactive Google Map */}
      <div className="rounded-2xl overflow-hidden border border-neutral-200 bg-neutral-100 relative">
        {useEmbedFallback ? (
          <iframe
            title="Community location on Google Maps"
            src={`https://maps.google.com/maps?q=${currentLat},${currentLng}&z=15&output=embed`}
            className="w-full h-64 sm:h-72 border-0"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        ) : (
          <div
            ref={mapContainerRef}
            data-testid="community-google-map"
            className="w-full h-64 sm:h-72 relative z-0"
          />
        )}
        <div className="px-3.5 py-2 bg-neutral-50 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500">
          <span>
            {useEmbedFallback
              ? 'Enter a PIN code, search, or use Detect My Location to reposition the map.'
              : 'Drag the pin or click anywhere on the map to adjust location.'}
          </span>
          <span className="font-mono">
            {currentLat.toFixed(4)}, {currentLng.toFixed(4)}
          </span>
        </div>
      </div>

      {/* Selected Address & Confirm Location Action */}
      <div
        className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
          value.confirmed
            ? 'bg-neutral-50 border-black'
            : fieldErrors.location
              ? 'bg-red-50/40 border-red-400'
              : 'bg-neutral-50 border-neutral-200'
        }`}
      >
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-neutral-500">
            <MapPin className="w-3.5 h-3.5 text-black" />
            <span>Selected Address</span>
          </div>
          <p className="text-xs font-semibold text-black break-words">{displayAddress}</p>
        </div>

        <button
          type="button"
          onClick={handleConfirmLocation}
          disabled={!canConfirm}
          className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold transition shrink-0 ${
            value.confirmed
              ? 'bg-black text-white'
              : 'bg-white border border-black text-black hover:bg-black hover:text-white'
          } disabled:opacity-40`}
        >
          <Check className="w-3.5 h-3.5" />
          <span>{value.confirmed ? 'Location Confirmed' : 'Confirm Location'}</span>
        </button>
      </div>

      {fieldErrors.location && (
        <p className="text-xs text-red-600 font-medium">{fieldErrors.location}</p>
      )}
    </div>
  );
}

export default CommunityLocationPicker;
