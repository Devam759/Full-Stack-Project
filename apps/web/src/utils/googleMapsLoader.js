let loaderPromise = null;

/**
 * Loads the Google Maps JavaScript API once when VITE_GOOGLE_MAPS_API_KEY is configured.
 * Returns null if no API key is configured or if running outside a browser.
 *
 * @returns {Promise<typeof window.google.maps | null>}
 */
export function loadGoogleMaps() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }

  if (window.google?.maps) {
    return Promise.resolve(window.google.maps);
  }

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    return Promise.resolve(null);
  }

  if (!loaderPromise) {
    loaderPromise = new Promise((resolve) => {
      const existing = document.querySelector('script[data-google-maps-loader="true"]');
      if (existing) {
        existing.addEventListener('load', () => resolve(window.google?.maps || null), {
          once: true,
        });
        existing.addEventListener('error', () => resolve(null), { once: true });
        return;
      }

      const script = document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places&language=en&region=IN`;
      script.async = true;
      script.defer = true;
      script.dataset.googleMapsLoader = 'true';
      script.onload = () => resolve(window.google?.maps || null);
      script.onerror = () => resolve(null);
      document.head.appendChild(script);
    });
  }

  return loaderPromise;
}

/**
 * Loads the Google Maps Places library (for Places API New Autocomplete & Place Details).
 *
 * @returns {Promise<object | null>}
 */
export async function loadPlacesLibrary() {
  const maps = await loadGoogleMaps();
  if (!maps) return null;
  if (typeof maps.importLibrary === 'function') {
    try {
      return await maps.importLibrary('places');
    } catch {
      return maps.places || null;
    }
  }
  return maps.places || null;
}
