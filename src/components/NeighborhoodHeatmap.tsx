"use client";

import { useEffect, useRef } from "react";
import type { NeighborhoodHeatMetric } from "@/types";
import "leaflet/dist/leaflet.css";

export type HeatmapMode = "demand" | "donations";

export function NeighborhoodHeatmap({
  metrics,
  mode,
}: {
  metrics: NeighborhoodHeatMetric[];
  mode: HeatmapMode;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);

  useEffect(() => {
    let active = true;
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;

    async function renderMap() {
      if (!containerRef.current) return;
      const L = await import("leaflet");
      if (!active || !containerRef.current) return;

      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }

      const validMetrics = metrics.filter(
        (m) =>
          Number.isFinite(m.latitude) &&
          Number.isFinite(m.longitude) &&
          (m.latitude !== 0 || m.longitude !== 0)
      );

      const center: [number, number] =
        validMetrics.length > 0
          ? [validMetrics[0].latitude, validMetrics[0].longitude]
          : [15.3694, 44.191];

      const map = L.map(containerRef.current, {
        center,
        zoom: validMetrics.length > 0 ? 12 : 6,
      });

      L.tileLayer("/api/tiles/{z}/{x}/{y}?layer=osm", {
        maxZoom: 18,
        attribution: "&copy; OpenStreetMap contributors",
      }).addTo(map);

      const maxVal = Math.max(
        1,
        ...validMetrics.map((m) =>
          mode === "demand" ? m.demandScore : m.totalPublished
        )
      );

      const bounds: [number, number][] = [];

      validMetrics.forEach((m) => {
        bounds.push([m.latitude, m.longitude]);
        const value = mode === "demand" ? m.demandScore : m.totalPublished;
        const ratio = Math.max(0.15, value / maxVal);

        const baseColor =
          mode === "demand"
            ? ratio > 0.7
              ? "#DC2626"
              : ratio > 0.4
                ? "#F97316"
                : "#F59E0B"
            : ratio > 0.7
              ? "#059669"
              : ratio > 0.4
                ? "#0EA5E9"
                : "#6366F1";

        const outerRadius = 260 + ratio * 650;
        const innerRadius = 110 + ratio * 240;

        // Outer heat halo
        L.circle([m.latitude, m.longitude], {
          radius: outerRadius,
          stroke: false,
          fillColor: baseColor,
          fillOpacity: 0.16 + ratio * 0.16,
        }).addTo(map);

        // Inner intense core with safe DOM popup
        const popupEl = document.createElement("div");
        popupEl.setAttribute("dir", "rtl");
        popupEl.style.fontFamily = "sans-serif";
        popupEl.style.minWidth = "170px";

        const titleEl = document.createElement("strong");
        titleEl.textContent = m.neighborhood;
        popupEl.appendChild(titleEl);

        if (m.city) {
          popupEl.appendChild(document.createTextNode(` — ${m.city}`));
        }
        popupEl.appendChild(document.createElement("br"));

        const lines = [
          `الحاويات: ${m.binCount} (${m.cooledBinCount} مبردة)`,
          `إجمالي التبرعات: ${m.totalPublished} وجبة`,
          `تم استلامها: ${m.totalClaimed} (${m.claimRate}%)`,
          `المتاح حالياً: ${m.availableNow}`,
        ];
        lines.forEach((line) => {
          const p = document.createElement("div");
          p.style.fontSize = "12px";
          p.style.marginTop = "2px";
          p.textContent = line;
          popupEl.appendChild(p);
        });

        L.circle([m.latitude, m.longitude], {
          radius: innerRadius,
          color: baseColor,
          weight: 2,
          fillColor: baseColor,
          fillOpacity: 0.48,
        })
          .bindPopup(popupEl)
          .addTo(map);
      });

      if (bounds.length > 1) {
        map.fitBounds(bounds, { padding: [45, 45], maxZoom: 14 });
      }

      resizeTimer = setTimeout(() => {
        map.invalidateSize();
      }, 150);

      mapRef.current = map;
    }

    renderMap();

    return () => {
      active = false;
      if (resizeTimer) clearTimeout(resizeTimer);
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [metrics, mode]);

  return (
    <div
      dir="ltr"
      ref={containerRef}
      className="w-full h-[380px] rounded-2xl border border-etaam-border overflow-hidden z-0"
    />
  );
}
