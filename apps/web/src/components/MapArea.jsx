import React, { useEffect, useRef, useState } from 'react';
import { loadGoogleMaps } from '../utils/googleMapsLoader.js';

export function MapArea({ center = [77.59, 12.97], radiusMeters = 800, className = 'h-48' }) {
  const mapContainerRef = useRef(null);
  const [useEmbedFallback, setUseEmbedFallback] = useState(
    !import.meta.env.VITE_GOOGLE_MAPS_API_KEY,
  );

  // center is GeoJSON [lng, lat]
  const lat = Number(center[1]);
  const lng = Number(center[0]);

  useEffect(() => {
    let cancelled = false;

    async function initMap() {
      const maps = await loadGoogleMaps();
      if (cancelled || !mapContainerRef.current) return;

      if (!maps) {
        setUseEmbedFallback(true);
        return;
      }

      setUseEmbedFallback(false);
      const position = { lat, lng };
      const map = new maps.Map(mapContainerRef.current, {
        center: position,
        zoom: 14,
        disableDefaultUI: true,
        gestureHandling: 'cooperative',
      });

      // Draw an approximate privacy circle rather than an exact pinpoint
      new maps.Circle({
        map,
        center: position,
        radius: radiusMeters,
        strokeColor: '#0d9488',
        strokeOpacity: 0.9,
        strokeWeight: 1.5,
        fillColor: '#0d9488',
        fillOpacity: 0.15,
      });
    }

    initMap();

    return () => {
      cancelled = true;
    };
  }, [lat, lng, radiusMeters]);

  return (
    <div
      className={`w-full rounded-brand overflow-hidden relative border border-slate-200 ${className}`}
    >
      {useEmbedFallback ? (
        <iframe
          title="Approximate area on Google Maps"
          src={`https://maps.google.com/maps?q=${lat},${lng}&z=14&output=embed`}
          className="w-full h-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      ) : (
        <div ref={mapContainerRef} className="w-full h-full z-0" />
      )}
      <div className="absolute top-2 left-2 z-10 bg-white/90 backdrop-blur-xs px-2 py-0.5 rounded text-[10px] font-medium text-slate-700 shadow-xs border border-slate-200">
        Approximate Area
      </div>
    </div>
  );
}

export default MapArea;
