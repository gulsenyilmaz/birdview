import { useMemo } from "react";

import type {
  CVBarLayerConfig,
  TimelineBarItem,
  TimelineXScale,
} from "../../../timelineTypes";

import {
  BAR_ROW_H,
  BAR_GAP,
  HIST_ROW_H,
} from "../../../timelineConstants";

import YearLine from "../../YearLine";



interface CVBarLayerProps {
  layer: CVBarLayerConfig;
  chartWidth: number;
  minYear: number;
  maxYear: number;
  selectedYear: number;
  setSelectedYear: (year: number) => void;
  xScale: TimelineXScale;
}

interface CVSegment {
  start: number;
  end: number;
  items: TimelineBarItem[];
}

interface CVRow {
  relationshipType: string;
  segments: Map<string, CVSegment>;
}

export default function CVBarLayer({
  layer,
  chartWidth,
  minYear,
  maxYear,
  selectedYear,
  setSelectedYear,
  xScale,
}: CVBarLayerProps) {
  const rows = useMemo(() => {
    const rowsByType = new Map<string, CVRow>();

    for (const item of layer.data) {
      const start = item.start_date ?? item.birth_date ?? minYear;
      const end = item.end_date ?? item.death_date ?? maxYear;

      if (start > end || start > maxYear || end < minYear) {
        continue;
      }

      const relationshipType = item.relationship_type_name?.trim() || "Other";

      let row = rowsByType.get(relationshipType);
      if (!row) {
        row = { relationshipType, segments: new Map() };
        rowsByType.set(relationshipType, row);
      }

      const visibleStart = Math.max(start, minYear);
      const visibleEnd = Math.min(end + 1, maxYear + 1);

      const key = `${visibleStart}:${visibleEnd}`;

      let segment = row.segments.get(key);
      if (!segment) {
        segment = { start: visibleStart, end: visibleEnd, items: [] };
        row.segments.set(key, segment);
      }

      segment.items.push(item);
    }

    return [...rowsByType.values()];
  }, [layer.data, minYear, maxYear]);

  const rowHeight = BAR_ROW_H + BAR_GAP;
  const layerHeight = Math.max(HIST_ROW_H, rows.length * rowHeight);

  return (
    <svg
      className="timeline-layer-svg bar-layer cv-bar-layer"
      width={chartWidth}
      height={layerHeight}
      viewBox={`0 0 ${chartWidth} ${layerHeight}`}
    >
      <line
        className="timeline-layer-separator"
        x1={0}
        y1={0}
        x2={chartWidth}
        y2={0}
      />

      {rows.map(({ relationshipType, segments }, rowIndex) => {
        const rowY = rowIndex * rowHeight;
        const color = layer.objectColor?.(relationshipType) ?? layer.color;

        const orderedSegments = [...segments.entries()].sort(
          ([, a], [, b]) => (b.end - b.start) - (a.end - a.start)
        );

        return (
          <g key={relationshipType}>
            {orderedSegments.map(([key, { start, end, items }]) => {
              const startX = xScale(start);
              const endX = xScale(end);
              const width = Math.min(
                chartWidth,
                Math.max(4, endX - startX)
              );
              const x = Math.min(startX, chartWidth - width);

              const tooltip = items
                .map((item) => {
                  const name = item.name || relationshipType;
                  const score = item.confidence_score;

                  return score == null ? name : `${name} · confidence_score: ${score}`;
                })
                .join("\n");

              const onSelect = layer.onSelect;

              return (
                <g
                  key={key}
                  className={onSelect ? "bar-item clickable" : "bar-item"}
                  onClick={
                    onSelect
                      ? (event) => {
                          event.stopPropagation();
                          onSelect(items[0]);
                        }
                      : undefined
                  }
                >
                  <title>{tooltip}</title>
                  <rect
                    className="bar-active-period"
                    x={x}
                    y={rowY}
                    width={width}
                    height={BAR_ROW_H}
                    fill={color}
                  />
                </g>
              );
            })}

            <text
              className="bar-label"
              x={4}
              y={rowY + BAR_ROW_H - 2}
              pointerEvents="none"
            >
              {relationshipType}
            </text>
          </g>
        );
      })}

      <YearLine
        selectedYear={selectedYear}
        xScale={xScale}
        height={layerHeight}
        setSelectedYear={setSelectedYear}
      />
    </svg>
  );
}