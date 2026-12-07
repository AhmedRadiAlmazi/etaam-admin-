"use client";

import { useEffect, useRef, useState } from "react";
import { Search, MapPin, Loader2 } from "lucide-react";
import type { BinRecord } from "@/types";
import "leaflet/dist/leaflet.css";

interface AreaResult {
  displayName: string;
  shortName: string;
  latitude: number;
  longitude: number;
}

interface BinsMapPickerProps {
  bins: BinRecord[];
  selectedLat: number | null;
  selectedLng: number | null;
  onSelectCoordinates: (lat: number, lng: number) => void;
}

/**
 * Interactive OpenStreetMap (Leaflet) map for viewing live bins, searching
 * areas/neighborhoods via Nominatim, and clicking anywhere to pick coordinates.
 */
export function BinsMapPicker({
  bins,
  selectedLat,
  selectedLng,
  onSelectCoordinates,
}: BinsMapPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const pickerMarkerRef = useRef<import("leaflet").CircleMarker | null>(null);
  const onSelectRef = useRef(onSelectCoordinates);
  onSelectRef.current = onSelectCoordinates;

  const [areaQuery, setAreaQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [areaResults, setAreaResults] = useState<AreaResult[]>([]);

  useEffect(() => {
    let active = true;
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;

    async function initMap() {
      if (!containerRef.current || mapRef.current) return;
      const L = await import("leaflet");
      if (!active || !containerRef.current) return;

      const hasCoords = selectedLat !== null && selectedLng !== null;
      const initialCenter: [number, number] = hasCoords
        ? [selectedLat, selectedLng]
        : bins.length > 0
          ? [bins[0].latitude, bins[0].longitude]
          : [0, 0];
      const initialZoom = hasCoords || bins.length > 0 ? 13 : 2;

      const map = L.map(containerRef.current, {
        center: initialCenter,
        zoom: initialZoom,
      });

      // Proxied 100% free OpenStreetMap layers (avoids localhost Referer blocks)
      const osmStandard = L.tileLayer("/api/tiles/{z}/{x}/{y}?layer=osm", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap contributors",
      });

      const osmHot = L.tileLayer("/api/tiles/{z}/{x}/{y}?layer=hot", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap contributors, Humanitarian style",
      });

      osmStandard.addTo(map);
      L.control
        .layers(
          {
            "OpenStreetMap": osmStandard,
            "خريطة الأحياء التفصيلية": osmHot,
          },
          undefined,
          { position: "topright" }
        )
        .addTo(map);

      if (!hasCoords && bins.length === 0 && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition((pos) => {
          if (!active || !mapRef.current) return;
          mapRef.current.setView([pos.coords.latitude, pos.coords.longitude], 13);
        });
      }

      // Render existing live bins from Firestore (DOM nodes prevent Stored XSS)
      const points: [number, number][] = [];
      bins.forEach((bin) => {
        points.push([bin.latitude, bin.longitude]);

        const popupEl = document.createElement("div");
        popupEl.setAttribute("dir", "rtl");
        popupEl.style.fontFamily = "sans-serif";

        const titleEl = document.createElement("strong");
        titleEl.textContent = bin.name;
        popupEl.appendChild(titleEl);
        popupEl.appendChild(document.createElement("br"));

        const locText = [bin.neighborhood, bin.city].filter(Boolean).join(" — ");
        if (locText) {
          popupEl.appendChild(document.createTextNode(locText));
          popupEl.appendChild(document.createElement("br"));
        }

        popupEl.appendChild(
          document.createTextNode(
            bin.hasCooling ? "❄️ حاوية مبردة" : "📦 حاوية عادية"
          )
        );

        L.circleMarker([bin.latitude, bin.longitude], {
          radius: 9,
          color: "#ffffff",
          weight: 2,
          fillColor: bin.hasCooling ? "#0E7490" : "#156343",
          fillOpacity: 0.95,
        })
          .bindPopup(popupEl)
          .addTo(map);
      });

      if (!hasCoords && points.length > 1) {
        map.fitBounds(points, { padding: [40, 40], maxZoom: 15 });
      }

      map.on("click", (e: import("leaflet").LeafletMouseEvent) => {
        const { lat, lng } = e.latlng;
        onSelectRef.current(Number(lat.toFixed(6)), Number(lng.toFixed(6)));
      });

      resizeTimer = setTimeout(() => {
        map.invalidateSize();
      }, 150);

      mapRef.current = map;
    }

    initMap();

    return () => {
      active = false;
      if (resizeTimer) clearTimeout(resizeTimer);
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        pickerMarkerRef.current = null;
      }
    };
    // Re-init map when bin list changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bins]);

  useEffect(() => {
    async function syncSelectionPin() {
      const map = mapRef.current;
      if (!map || selectedLat === null || selectedLng === null) return;
      const L = await import("leaflet");

      if (pickerMarkerRef.current) {
        pickerMarkerRef.current.setLatLng([selectedLat, selectedLng]);
      } else {
        pickerMarkerRef.current = L.circleMarker([selectedLat, selectedLng], {
          radius: 10,
          color: "#ffffff",
          weight: 3,
          fillColor: "#B86B1A",
          fillOpacity: 0.95,
        })
          .bindTooltip("الموقع المحدد للحاوية الجديدة", { direction: "top" })
          .addTo(map);
      }
    }

    syncSelectionPin();
  }, [selectedLat, selectedLng]);

  async function handleAreaSearch() {
    const q = areaQuery.trim();
    if (q.length < 2) {
      setSearchError("أدخل اسم المدينة أو الحي أولاً.");
      return;
    }

    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
      const data = (await res.json()) as {
        results?: AreaResult[];
        error?: string;
      };
      if (!res.ok) {
        setSearchError(data.error || "تعذر البحث عن المنطقة");
        setAreaResults([]);
        return;
      }
      const list = data.results || [];
      setAreaResults(list);
      if (list.length === 0) {
        setSearchError(`لم يتم العثور على نتائج مطابقة لـ "${q}".`);
      }
    } catch {
      setSearchError("تعذر الاتصال بخدمة البحث عن المناطق.");
    } finally {
      setSearching(false);
    }
  }

  function handleSelectArea(area: AreaResult) {
    setAreaResults([]);
    setSearchError(null);
    const lat = Number(area.latitude.toFixed(6));
    const lng = Number(area.longitude.toFixed(6));
    onSelectCoordinates(lat, lng);
    if (mapRef.current) {
      mapRef.current.flyTo([lat, lng], 15, { duration: 0.8 });
    }
  }

  return (
    <div className="space-y-3">
      {/* Area Search Bar + Button */}
      <div className="relative">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-etaam-ink-muted absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={areaQuery}
              onChange={(e) => setAreaQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAreaSearch();
                }
              }}
              placeholder="ابحث عن حي، شارع، أو مدينة (مثال: حي حدة صنعاء)..."
              className="etaam-input pr-10"
            />
          </div>
          <button
            type="button"
            onClick={handleAreaSearch}
            disabled={searching}
            className="etaam-btn-primary shrink-0"
          >
            {searching ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            <span>بحث عن منطقة</span>
          </button>
        </div>

        {searchError ? (
          <p className="text-xs text-etaam-danger mt-1.5">{searchError}</p>
        ) : null}

        {areaResults.length > 0 ? (
          <div className="mt-2 rounded-xl border border-etaam-border bg-etaam-surface shadow-etaam divide-y divide-etaam-border/60 max-h-56 overflow-y-auto">
            {areaResults.map((area, idx) => (
              <button
                key={`${area.latitude}-${area.longitude}-${idx}`}
                type="button"
                onClick={() => handleSelectArea(area)}
                className="w-full text-right px-4 py-2.5 hover:bg-etaam-canvas/70 transition-colors flex items-start gap-2.5"
              >
                <MapPin className="h-4 w-4 text-etaam-primary shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-etaam-ink">
                    {area.shortName}
                  </p>
                  <p className="text-xs text-etaam-ink-muted truncate">
                    {area.displayName}
                  </p>
                </div>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div
        dir="ltr"
        ref={containerRef}
        className="w-full h-96 rounded-2xl border border-etaam-border overflow-hidden z-0"
      />
      <p className="text-xs text-etaam-ink-muted">
        ابحث عن المنطقة أو انقر على أي نقطة في الخريطة لتحديد إحداثيات الحاوية الجديدة تلقائياً، ويمكنك التبديل إلى خريطة الأحياء التفصيلية من أيقونة الطبقات أعلى يمين الخريطة.
      </p>
    </div>
  );
}
