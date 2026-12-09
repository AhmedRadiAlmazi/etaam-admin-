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

        const foodCount = Number(bin.availableFoodCount ?? 0);
        const hasFood = foodCount > 0;

        popupEl.appendChild(
          document.createTextNode(
            bin.hasCooling ? "❄️ حاوية مبردة" : "🧡 حاوية عادية"
          )
        );
        popupEl.appendChild(document.createElement("br"));
        const foodLine = document.createElement("span");
        foodLine.style.fontWeight = "700";
        foodLine.style.color = hasFood ? "#059669" : "#64748b";
        foodLine.textContent = hasFood
          ? `الوجبات المتاحة الآن: ${foodCount}`
          : "لا توجد وجبات متاحة حالياً";
        popupEl.appendChild(foodLine);

        const gradient = bin.hasCooling
          ? "linear-gradient(135deg, #38bdf8, #0284c7)"
          : "linear-gradient(135deg, #ff8a5b, #f97316)";
        const pulseColor = bin.hasCooling
          ? "rgba(2, 132, 199, 0.48)"
          : "rgba(249, 115, 22, 0.48)";
        const shadowColor = bin.hasCooling
          ? "rgba(2, 132, 199, 0.4)"
          : "rgba(249, 115, 22, 0.4)";

        const iconSvg = bin.hasCooling
          ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="2" y1="12" x2="22" y2="12"/><line x1="12" y1="2" x2="12" y2="22"/><path d="m20 16-4-4 4-4"/><path d="m4 8 4 4-4 4"/><path d="m16 4-4 4-4-4"/><path d="m8 20 4-4 4 4"/></svg>`
          : `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`;

        const badgeHtml = hasFood
          ? `<span class="etaam-map-bin-badge">${foodCount > 9 ? "9+" : foodCount}</span>`
          : "";
        const pulseHtml = hasFood
          ? `<span class="etaam-map-bin-pulse" style="background:${pulseColor};border:1.5px solid ${pulseColor};"></span>`
          : "";

        const divIcon = L.divIcon({
          className: "",
          iconSize: [34, 34],
          iconAnchor: [17, 17],
          popupAnchor: [0, -16],
          html: `<div class="etaam-map-bin-wrap">${pulseHtml}<div class="etaam-map-bin-pin" style="background:${gradient};box-shadow:0 3px 8px ${shadowColor};">${iconSvg}</div>${badgeHtml}</div>`,
        });

        L.marker([bin.latitude, bin.longitude], { icon: divIcon })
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
