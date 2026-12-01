import React, { useEffect, useRef, useState, useCallback } from 'react';
import { MapPin, Search, Navigation, AlertCircle, Loader2, Check } from 'lucide-react';
import { loadGoogleMaps, loadPlacesLibrary } from '../utils/googleMapsLoader.js';
import { apiRequest } from '../api/client.js';

const PIN_REGEX = /^\d{6}$/;
const DEFAULT_VIEW_CENTER = { lat: 20.5937, lng: 78.9629 };

/**
 * Extracts structured address fields (including postal_code) from a Google Maps
 * GeocoderResult or Places API (New) Place object.
 *
 * @param {object} result - Google Maps GeocoderResult / Places API (New) Place
 * @returns {{ pinCode: string, country: string, state: string, city: string, locality: string, formattedAddress: string, placeId: string }}
 */
export function parseGoogleAddressResult(result) {
  const components = result?.addressComponents || result?.address_components || [];
  const findComponent = (...types) => {
    for (const type of types) {
      const found = components.find((c) => Array.isArray(c.types) && c.types.includes(type));
      if (found) {
        return found.longText || found.long_name || found.shortText || found.short_name || '';
      }
    }
    return '';
  };

  const rawPostal = findComponent('postal_code').replace(/\D/g, '');

  return {
    pinCode: PIN_REGEX.test(rawPostal) ? rawPostal : '',
    country: findComponent('country'),
    state: findComponent('administrative_area_level_1'),
    city: findComponent('locality', 'administrative_area_level_2', 'postal_town'),
    locality: findComponent(
      'sublocality_level_1',
      'sublocality_level_2',
      'sublocality',
      'neighborhood',
      'route',
    ),
    formattedAddress: result?.formattedAddress || result?.formatted_address || '',
    placeId: result?.id || result?.place_id || '',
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
  const searchContainerRef = useRef(null);
  const searchDebounceRef = useRef(null);
  const searchSeqRef = useRef(0);
  const sessionTokenRef = useRef(null);
  const hasUserInteractedRef = useRef(false);
  const autoDetectTriggeredRef = useRef(false);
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
  const [availableLocalities, setAvailableLocalities] = useState([]);
  const [detectingGps, setDetectingGps] = useState(false);
  const [reversing, setReversing] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [searchEmpty, setSearchEmpty] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [selectingPlace, setSelectingPlace] = useState(false);
  const optionRefs = useRef([]);

  const hasCoordinates =
    Array.isArray(value?.coordinates) &&
    value.coordinates.length === 2 &&
    Number.isFinite(Number(value.coordinates[0])) &&
    Number.isFinite(Number(value.coordinates[1]));

  const currentLng = hasCoordinates ? Number(value.coordinates[0]) : DEFAULT_VIEW_CENTER.lng;
  const currentLat = hasCoordinates ? Number(value.coordinates[1]) : DEFAULT_VIEW_CENTER.lat;

  const updateLocationValue = useCallback(
    (patch) => {
      const nextValue = {
        ...valueRef.current,
        ...patch,
      };
      valueRef.current = nextValue;
      onChange(nextValue);
    },
    [onChange],
  );

  const syncMapPosition = useCallback((lat, lng, zoom) => {
    const pos = { lat, lng };
    if (markerInstanceRef.current) {
      markerInstanceRef.current.setPosition(pos);
      if (mapInstanceRef.current && !markerInstanceRef.current.getMap()) {
        markerInstanceRef.current.setMap(mapInstanceRef.current);
      }
    }
    if (mapInstanceRef.current) {
      mapInstanceRef.current.panTo(pos);
      if (zoom) mapInstanceRef.current.setZoom(zoom);
    }
  }, []);

  const geocodeAddressWithGoogle = useCallback(async (addressText) => {
    if (!geocoderRef.current || !addressText) return null;
    return new Promise((resolve) => {
      geocoderRef.current.geocode({ address: addressText, language: 'en' }, (results, status) => {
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
    async (pin, { centerMap = true, isAutoDetect = false, preferredLocality = '' } = {}) => {
      if (!PIN_REGEX.test(pin)) return false;
      if (isAutoDetect && hasUserInteractedRef.current) return false;

      lastLookedUpPinRef.current = pin;
      setLookingUpPin(true);
      setPinError('');
      setGeoError('');

      try {
        const data = await apiRequest(`/locations/pincode/${pin}`);
        if (isAutoDetect && hasUserInteractedRef.current) return false;

        const rawLocalities = Array.isArray(data.localities) ? data.localities : [];
        const existingLocality = (preferredLocality || valueRef.current?.locality || '').trim();
        const mergedLocalities =
          existingLocality && !rawLocalities.includes(existingLocality)
            ? [existingLocality, ...rawLocalities]
            : rawLocalities;
        setAvailableLocalities(mergedLocalities);

        const selectedLocality = existingLocality || mergedLocalities[0] || '';

        let nextCoords = valueRef.current?.coordinates || null;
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
        });

        setGeoStatus(`PIN code ${pin} resolved to ${data.city}, ${data.state}.`);
        if (onClearFieldError) {
          onClearFieldError('pinCode');
          onClearFieldError('city');
          onClearFieldError('location');
        }
        return true;
      } catch (err) {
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
      if (isAutoDetect && hasUserInteractedRef.current) return;
      setReversing(true);
      setGeoError('');
      const nextCoords = [Number(lng.toFixed(6)), Number(lat.toFixed(6))];

      try {
        let parsed = null;

        // 1. Prefer Google Maps Geocoder when JS API is loaded
        if (geocoderRef.current) {
          const results = await new Promise((resolve) => {
            geocoderRef.current.geocode(
              { location: { lat, lng }, language: 'en' },
              (res, status) => {
                if (status === 'OK' && Array.isArray(res) && res.length > 0) {
                  resolve(res);
                } else {
                  resolve([]);
                }
              },
            );
          });

          if (isAutoDetect && hasUserInteractedRef.current) return;

          if (results.length > 0) {
            const parsedList = results.map(parseGoogleAddressResult);
            const primaryParsed = parsedList[0];
            const withPostal = parsedList.find((r) => r.pinCode);
            const withLocality = parsedList.find((r) => r.locality);
            const withCity = parsedList.find((r) => r.city);
            const withState = parsedList.find((r) => r.state);
            const withCountry = parsedList.find((r) => r.country);
            parsed = {
              ...primaryParsed,
              pinCode: primaryParsed.pinCode || withPostal?.pinCode || '',
              locality: primaryParsed.locality || withLocality?.locality || '',
              city: primaryParsed.city || withCity?.city || '',
              state: primaryParsed.state || withState?.state || '',
              country: primaryParsed.country || withCountry?.country || '',
            };
          }
        }

        // 2. Fallback / supplement via backend /locations/reverse (Nominatim) if Google missed postal code or isn't loaded
        if (!parsed || !parsed.pinCode) {
          const rev = await apiRequest(
            `/locations/reverse?lat=${lat.toFixed(6)}&lng=${lng.toFixed(6)}`,
          ).catch(() => null);

          if (isAutoDetect && hasUserInteractedRef.current) return;

          if (rev) {
            parsed = {
              pinCode: parsed?.pinCode || rev.pinCode || '',
              country: parsed?.country || rev.country || '',
              state: parsed?.state || rev.state || '',
              city: parsed?.city || (rev.city && rev.city !== 'Unknown' ? rev.city : ''),
              locality: parsed?.locality || rev.locality || '',
              formattedAddress: parsed?.formattedAddress || rev.label || '',
              placeId: parsed?.placeId || '',
            };
          }
        }

        if (!parsed) {
          updateLocationValue({ coordinates: nextCoords });
          return;
        }

        // Never invent a PIN code; leave empty if none returned
        const resolvedPin = PIN_REGEX.test(parsed.pinCode || '') ? parsed.pinCode : '';

        if (resolvedPin) {
          updateLocationValue({
            pinCode: resolvedPin,
            country: parsed.country || valueRef.current.country,
            state: parsed.state || valueRef.current.state,
            city: parsed.city || valueRef.current.city,
            locality: parsed.locality || valueRef.current.locality,
            formattedAddress: parsed.formattedAddress,
            placeId: parsed.placeId,
            coordinates: nextCoords,
          });
          await lookupPinCode(resolvedPin, {
            centerMap: false,
            isAutoDetect,
            preferredLocality: parsed.locality,
          });
          updateLocationValue({
            coordinates: nextCoords,
            formattedAddress: parsed.formattedAddress || valueRef.current.formattedAddress,
            placeId: parsed.placeId || valueRef.current.placeId,
          });
          return;
        }

        if (parsed.locality) {
          setAvailableLocalities((prev) =>
            prev.length > 0 && !prev.includes(parsed.locality) ? [parsed.locality, ...prev] : prev,
          );
        }

        updateLocationValue({
          pinCode: resolvedPin,
          country: parsed.country || valueRef.current.country,
          state: parsed.state || valueRef.current.state,
          city: parsed.city || valueRef.current.city,
          locality: parsed.locality || valueRef.current.locality,
          formattedAddress: parsed.formattedAddress || valueRef.current.formattedAddress,
          placeId: parsed.placeId || '',
          coordinates: nextCoords,
        });

        if (parsed.city && onClearFieldError) onClearFieldError('city');
        if (resolvedPin && onClearFieldError) onClearFieldError('pinCode');
        if (onClearFieldError) onClearFieldError('location');
      } catch {
        updateLocationValue({ coordinates: nextCoords });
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
          if (isAuto && hasUserInteractedRef.current) return;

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
        zoom: hasCoordinates ? 14 : 5,
        mapTypeControl: false,
        streetViewControl: false,
        zoomControl: true,
        fullscreenControl: true,
      });

      const marker = new maps.Marker({
        position: startPos,
        map: hasCoordinates ? map : null,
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
          if (!marker.getMap()) marker.setMap(map);
          marker.setPosition(e.latLng);
          map.panTo(e.latLng);
          setGeoStatus('Pin moved. Updating PIN code & address...');
          reverseGeocodeCoords(e.latLng.lat(), e.latLng.lng());
        }),
      );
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
    if (mapsReady && hasCoordinates) {
      syncMapPosition(currentLat, currentLng);
    }
  }, [currentLat, currentLng, hasCoordinates, mapsReady, syncMapPosition]);

  // Automatic GPS detection once on Create Community mount
  useEffect(() => {
    if (autoDetectOnMount && !autoDetectTriggeredRef.current && !hasUserInteractedRef.current) {
      autoDetectTriggeredRef.current = true;
      detectGpsLocation({ isAuto: true });
    }
  }, [autoDetectOnMount, detectGpsLocation]);

  const handlePinInputChange = (e) => {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
    hasUserInteractedRef.current = true;
    setPinError('');

    if (digits.length < 6) {
      setAvailableLocalities([]);
    }

    updateLocationValue({ pinCode: digits });

    if (onClearFieldError) {
      onClearFieldError('pinCode');
      onClearFieldError('location');
    }

    if (PIN_REGEX.test(digits) && digits !== lastLookedUpPinRef.current) {
      lookupPinCode(digits, { centerMap: true });
    }
  };

  // Keep highlighted option visible when navigating via keyboard
  useEffect(() => {
    if (activeIndex >= 0 && optionRefs.current[activeIndex]) {
      optionRefs.current[activeIndex].scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex]);

  // Close search dropdown on outside click & cleanup debounce timer
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
        setSearchResults([]);
        setSearchEmpty(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    };
  }, []);

  const fetchPlacePredictions = useCallback(
    async (rawQuery) => {
      const q = rawQuery.trim();
      if (q.length < 2) {
        setSearchResults([]);
        setSearchEmpty(false);
        setSearchError('');
        setSearching(false);
        return;
      }

      const seq = ++searchSeqRef.current;
      setSearching(true);
      setSearchError('');
      setSearchEmpty(false);

      try {
        const placesLib = await loadPlacesLibrary();
        if (seq !== searchSeqRef.current) return;

        if (!placesLib?.AutocompleteSuggestion?.fetchAutocompleteSuggestions) {
          setSearchResults([]);
          setSearchError(
            !import.meta.env.VITE_GOOGLE_MAPS_API_KEY
              ? 'Google Places search is unavailable because VITE_GOOGLE_MAPS_API_KEY is not configured. Please enter a PIN code or click the map.'
              : 'Google Places API (New) is unavailable. Ensure Places API (New) is enabled, or select your location using PIN code or the map.',
          );
          return;
        }

        if (!sessionTokenRef.current && placesLib.AutocompleteSessionToken) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }

        const request = {
          input: q,
          includedRegionCodes: ['in'],
          language: 'en',
        };

        if (sessionTokenRef.current) {
          request.sessionToken = sessionTokenRef.current;
        }

        if (hasCoordinates) {
          request.locationBias = {
            center: { lat: currentLat, lng: currentLng },
            radius: 25000,
          };
        }

        const { suggestions } =
          await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions(request);

        if (seq !== searchSeqRef.current) return;

        const predictions = (suggestions || [])
          .filter((s) => s.placePrediction)
          .map((s) => {
            const pred = s.placePrediction;
            const mainText = pred.mainText?.toString?.() || pred.text?.toString?.() || '';
            const secondaryText = pred.secondaryText?.toString?.() || '';
            const fullText =
              pred.text?.toString?.() || [mainText, secondaryText].filter(Boolean).join(', ');
            return {
              placeId: pred.placeId || '',
              mainText,
              secondaryText,
              fullText,
              placePrediction: pred,
            };
          });

        setSearchResults(predictions);
        setActiveIndex(-1);
        setSearchEmpty(predictions.length === 0);
      } catch (err) {
        if (seq !== searchSeqRef.current) return;
        setSearchResults([]);
        setActiveIndex(-1);
        setSearchEmpty(false);
        setSearchError(
          err?.message ||
            'Could not fetch Google Places suggestions. Please try again or select your location on the map.',
        );
      } finally {
        if (seq === searchSeqRef.current) {
          setSearching(false);
        }
      }
    },
    [currentLat, currentLng, hasCoordinates],
  );

  const handleSearchInputChange = (e) => {
    const nextVal = e.target.value;
    setSearchQuery(nextVal);
    setSearchError('');

    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }

    if (nextVal.trim().length < 2) {
      searchSeqRef.current += 1;
      sessionTokenRef.current = null;
      setSearchResults([]);
      setActiveIndex(-1);
      setSearchEmpty(false);
      setSearching(false);
      return;
    }

    searchDebounceRef.current = setTimeout(() => {
      fetchPlacePredictions(nextVal);
    }, 250);
  };

  const handleSelectPlacePrediction = async (item) => {
    hasUserInteractedRef.current = true;
    setSelectingPlace(true);
    setSearchError('');
    setSearchResults([]);
    setActiveIndex(-1);
    setSearchEmpty(false);
    setSearchQuery(item.fullText || item.mainText || '');

    try {
      const place = item.placePrediction.toPlace();
      await place.fetchFields({
        fields: ['id', 'formattedAddress', 'location', 'addressComponents', 'displayName'],
      });
      sessionTokenRef.current = null;

      const loc = place.location;
      if (!loc) {
        throw new Error('Selected place did not include coordinates.');
      }

      const lat = Number(loc.lat().toFixed(6));
      const lng = Number(loc.lng().toFixed(6));
      syncMapPosition(lat, lng, 15);

      const parsed = parseGoogleAddressResult(place);
      const formatted = parsed.formattedAddress || item.fullText || place.displayName || '';
      const placeId = parsed.placeId || item.placeId || '';

      updateLocationValue({
        pinCode: parsed.pinCode || '',
        country: parsed.country || valueRef.current.country,
        state: parsed.state || valueRef.current.state,
        city: parsed.city || valueRef.current.city,
        locality: parsed.locality || valueRef.current.locality,
        formattedAddress: formatted,
        placeId,
        coordinates: [lng, lat],
      });

      if (parsed.pinCode) {
        await lookupPinCode(parsed.pinCode, {
          centerMap: false,
          preferredLocality: parsed.locality,
        });
        updateLocationValue({
          coordinates: [lng, lat],
          formattedAddress: formatted,
          placeId,
        });
      } else if (parsed.locality) {
        setAvailableLocalities((prev) =>
          prev.length > 0 && !prev.includes(parsed.locality) ? [parsed.locality, ...prev] : prev,
        );
      }

      if (parsed.city && onClearFieldError) onClearFieldError('city');
      if (parsed.pinCode && onClearFieldError) onClearFieldError('pinCode');
      if (onClearFieldError) onClearFieldError('location');
      setGeoStatus('Location updated from Google Places.');
    } catch (err) {
      setSearchError(
        err?.message ||
          'Could not load details for the selected place. Please try another or click the map.',
      );
    } finally {
      setSelectingPlace(false);
    }
  };

  const handleFieldChange = (field, nextVal) => {
    hasUserInteractedRef.current = true;
    updateLocationValue({ [field]: nextVal });
    if (onClearFieldError) {
      onClearFieldError(field);
      onClearFieldError('location');
    }
  };

  const displayAddress =
    value.formattedAddress ||
    [value.locality, value.city, value.state, value.country, value.pinCode]
      .filter(Boolean)
      .join(', ') ||
    'No location selected yet';

  const detectedRegionSummary = [value.city, value.state, value.country].filter(Boolean).join(', ');

  return (
    <div className="space-y-5">
      {/* Header + Detect My Location button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-neutral-500">
          Location Details
        </span>
        <button
          type="button"
          onClick={() => detectGpsLocation({ isAuto: false })}
          disabled={detectingGps}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-neutral-300 hover:border-black bg-white text-xs font-bold text-black transition disabled:opacity-50"
        >
          {detectingGps ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Navigation className="w-3.5 h-3.5" />
          )}
          <span>{detectingGps ? 'Detecting...' : 'Detect My Location'}</span>
        </button>
      </div>

      {/* 1. PIN Code + Compact Detected Location Indicator */}
      <div>
        <label
          htmlFor="community-pincode"
          className="block text-xs font-bold text-neutral-800 mb-1.5"
        >
          PIN Code <span className="text-red-500">*</span>
        </label>
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative w-full sm:w-56 shrink-0">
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
              className={`w-full px-3.5 py-2.5 bg-neutral-50 focus:bg-white border rounded-xl text-sm font-medium outline-none transition pr-10 ${
                fieldErrors.pinCode || pinError
                  ? 'border-red-400 focus:border-red-500'
                  : 'border-neutral-200 focus:border-black'
              }`}
            />
            {lookingUpPin && (
              <Loader2 className="w-4 h-4 animate-spin text-neutral-500 absolute right-3.5 top-1/2 -translate-y-1/2" />
            )}
          </div>

          {detectedRegionSummary && (
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-neutral-100 text-xs font-medium text-neutral-800 min-w-0 max-w-full">
              <span className="w-4 h-4 rounded-full bg-black text-white inline-flex items-center justify-center shrink-0">
                <Check className="w-2.5 h-2.5" strokeWidth={3} />
              </span>
              <span className="truncate">{detectedRegionSummary}</span>
            </div>
          )}
        </div>
        {(fieldErrors.pinCode || pinError) && (
          <p className="text-xs text-red-600 mt-1.5 font-medium">
            {fieldErrors.pinCode || pinError}
          </p>
        )}
      </div>

      {/* 2. Area / Locality and Search Address or Place side by side */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <div className="md:col-span-5">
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

        {/* Live Google Places Autocomplete Search */}
        <div ref={searchContainerRef} className="md:col-span-7 relative">
          <label
            htmlFor="community-map-search"
            className="block text-xs font-bold text-neutral-800 mb-1.5"
          >
            Search Address or Place
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="community-map-search"
              type="text"
              role="combobox"
              value={searchQuery}
              onChange={handleSearchInputChange}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  if (searchResults.length > 0) {
                    e.preventDefault();
                    setActiveIndex((prev) => (prev < searchResults.length - 1 ? prev + 1 : 0));
                  }
                } else if (e.key === 'ArrowUp') {
                  if (searchResults.length > 0) {
                    e.preventDefault();
                    setActiveIndex((prev) => (prev > 0 ? prev - 1 : searchResults.length - 1));
                  }
                } else if (e.key === 'Escape') {
                  if (searchResults.length > 0 || searchEmpty) {
                    e.preventDefault();
                    setSearchResults([]);
                    setSearchEmpty(false);
                    setActiveIndex(-1);
                  }
                } else if (e.key === 'Tab') {
                  setSearchResults([]);
                  setSearchEmpty(false);
                  setActiveIndex(-1);
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  if (searchResults.length > 0) {
                    const targetIdx =
                      activeIndex >= 0 && activeIndex < searchResults.length ? activeIndex : 0;
                    handleSelectPlacePrediction(searchResults[targetIdx]);
                  } else if (searchQuery.trim().length >= 2) {
                    fetchPlacePredictions(searchQuery);
                  }
                }
              }}
              placeholder="Search apartments, universities, streets, or landmarks..."
              autoComplete="off"
              aria-autocomplete="list"
              aria-expanded={searchResults.length > 0 || searchEmpty}
              aria-controls="community-place-listbox"
              aria-activedescendant={
                activeIndex >= 0 && searchResults[activeIndex]
                  ? `community-place-option-${activeIndex}`
                  : undefined
              }
              className="w-full pl-9 pr-10 py-2.5 bg-neutral-50 focus:bg-white border border-neutral-200 focus:border-black rounded-xl text-sm outline-none transition"
            />
            {(searching || selectingPlace) && (
              <Loader2 className="w-4 h-4 animate-spin text-neutral-500 absolute right-3.5 top-1/2 -translate-y-1/2" />
            )}
          </div>

          {searchError && (
            <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2 mt-1.5 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{searchError}</span>
            </p>
          )}

          {(searchResults.length > 0 || searchEmpty) && (
            <div className="absolute z-30 left-0 right-0 mt-1 bg-white border border-neutral-200 rounded-xl shadow-lg overflow-hidden">
              {searchEmpty ? (
                <div className="px-3.5 py-3 text-xs text-neutral-500">
                  No matching places found. Try another search or click on the map.
                </div>
              ) : (
                <>
                  <ul
                    id="community-place-listbox"
                    role="listbox"
                    aria-label="Place suggestions"
                    className="max-h-56 overflow-y-auto divide-y divide-neutral-100"
                  >
                    {searchResults.map((res, idx) => {
                      const isActive = activeIndex === idx;
                      return (
                        <li
                          key={res.placeId || `${res.fullText}-${idx}`}
                          id={`community-place-option-${idx}`}
                          role="option"
                          aria-selected={isActive}
                          ref={(el) => {
                            optionRefs.current[idx] = el;
                          }}
                        >
                          <button
                            type="button"
                            tabIndex={-1}
                            onMouseEnter={() => setActiveIndex(idx)}
                            onClick={() => handleSelectPlacePrediction(res)}
                            className={`w-full text-left px-3.5 py-2.5 flex items-start gap-2.5 transition ${
                              isActive
                                ? 'bg-neutral-100 ring-1 ring-inset ring-black/15'
                                : 'hover:bg-neutral-50'
                            }`}
                          >
                            <MapPin className="w-4 h-4 text-neutral-500 mt-0.5 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-black truncate">
                                {res.mainText}
                              </div>
                              {res.secondaryText && (
                                <div className="text-[11px] text-neutral-500 truncate">
                                  {res.secondaryText}
                                </div>
                              )}
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="px-3.5 py-1.5 bg-neutral-50 border-t border-neutral-100 text-[10px] text-neutral-400 text-right">
                    Powered by Google
                  </div>
                </>
              )}
            </div>
          )}
        </div>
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

      {/* 3. Interactive Google Map */}
      <div className="rounded-none overflow-hidden border border-neutral-200 bg-neutral-100 relative">
        {useEmbedFallback ? (
          <iframe
            title="Community location on Google Maps"
            src={`https://maps.google.com/maps?q=${currentLat},${currentLng}&z=${hasCoordinates ? 15 : 5}&output=embed`}
            className="w-full h-72 sm:h-80 border-0"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        ) : (
          <div
            ref={mapContainerRef}
            data-testid="community-google-map"
            className="w-full h-72 sm:h-80 relative z-0"
          />
        )}
      </div>

      {/* 4. Selected Address & Coordinates below the map */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 pt-1">
        <div className="flex items-start gap-2 min-w-0">
          <MapPin className="w-4 h-4 text-black shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-black break-words">{displayAddress}</p>
            <p className="text-xs text-neutral-500 mt-0.5">
              Drag the pin or click the map to adjust.
            </p>
          </div>
        </div>
        <span className="text-xs font-mono text-neutral-400 shrink-0 sm:pt-0.5">
          {hasCoordinates
            ? `${currentLat.toFixed(4)}, ${currentLng.toFixed(4)}`
            : 'No coordinates selected'}
        </span>
      </div>

      {(fieldErrors.city || fieldErrors.location) && (
        <p className="text-xs text-red-600 font-medium">
          {fieldErrors.location || fieldErrors.city}
        </p>
      )}
    </div>
  );
}

export default CommunityLocationPicker;
