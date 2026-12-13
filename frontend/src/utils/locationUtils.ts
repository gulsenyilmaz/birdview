import type { Location as HumanLocation } from "../entities/Location";
import type { WebMercatorViewport } from "@deck.gl/core";

interface Location {
  lon: number;
  lat: number;
}

export function findHumanLocationAtYear(
  locations: readonly HumanLocation[],
  year: number,
): HumanLocation | undefined {
  let bestLocation: HumanLocation | undefined;
  let bestIsActive = false;
  let bestYear = -Infinity;

  for (const location of locations) {
    const start = location.start_date ?? location.end_date;
    if (
      location.relationship_type_name === "has_works_in" ||
      start == null || !Number.isFinite(start) || start > year ||
      !Number.isFinite(location.loc_lon) || !Number.isFinite(location.loc_lat)
    ) continue;

    const end = Math.max(start, location.end_date ?? start);
    const isActive = end >= year;
    const locationYear = isActive ? start : end;
    const visitOrder = location.visit_order ?? -Infinity;
    const bestVisitOrder = bestLocation?.visit_order ?? -Infinity;

    if (
      (isActive && !bestIsActive) ||
      (isActive === bestIsActive && (
        locationYear > bestYear ||
        (locationYear === bestYear && visitOrder > bestVisitOrder)
      ))
    ) {
      bestLocation = location;
      bestIsActive = isActive;
      bestYear = locationYear;
    }
  }

  return bestLocation;
}

interface BoundsResult {
  centerLon: number;
  centerLat: number;
  zoom: number;
}

export function computeBounds(locations: Location[], detailMode: Boolean = false): BoundsResult {
  if (!locations.length) return { centerLon: 0, centerLat: 0, zoom: 1 };

  const lons = locations.map(loc => loc.lon);
  const lats = locations.map(loc => loc.lat);

  const minLon = Math.min(...lons);
  const maxLon = Math.max(...lons);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);

  const lonDiff = maxLon - minLon;
  const latDiff = maxLat - minLat;
  const maxDiff = Math.max(lonDiff, latDiff);

  let zoom = 6;
  if (maxDiff > 220) return { centerLon:0- (detailMode ? 55 : 0), centerLat:25.0, zoom:1 };
  else if (maxDiff > 150) zoom = 1.7;
  else if (maxDiff > 80) zoom = 2.5;
  else if (maxDiff > 30) zoom = 2.9;
  else if (maxDiff > 15) zoom = 3.8;
  else if (maxDiff > 8) zoom = 4.6;
  else if (maxDiff > 4) zoom = 5.2;
  else if (maxDiff > 3) zoom = 5.7;
  else zoom = 6;

  const centerLon = (minLon + maxLon) / 2 - (detailMode ? 20 / zoom : 0); 
  const centerLat = (minLat + maxLat) / 2 ;

  // console.log("Computed bounds:", maxDiff, centerLon, centerLat, zoom );

  return { centerLon, centerLat, zoom };
}



// export function offsetFibonacciPosition(lon:number, lat:number, index:number,  zoom = 1.5) {
//   const angle = index* 2 * (Math.PI / 100); 
//   const radius = 0.02*index;

//   const newLon = lon + radius * Math.cos(angle);
//   const newLat = lat + radius * Math.sin(angle);

//   return [newLon, newLat];
// }


export function offsetFibonacciPosition(
  lon: number,
  lat: number,
  age: number,
  zoom = 1.5,
  cityIndex = 0  // yeni parametre
): [number, number] {

  const baseAngle = age * 2*Math.PI/60; // altın oran ile ilişkili açı
  const angleOffset = -cityIndex * ((2*Math.PI/60) /zoom); // aynı yaş+şehirdekiler azıcık sapma alır
  const angle = baseAngle+ angleOffset;


  
  const radiusY = 0.03*age/zoom ;
  const radiusX = 0.03*age/zoom;
  const newLon = lon + radiusX * Math.cos(angle);
  const newLat = lat + radiusY * Math.sin(angle);

  return [newLon, newLat];
}

export function offsetSpiralPositionWithSpacing(
  lon: number,
  lat: number,
  age: number,
  viewport: WebMercatorViewport,
  cityIndex = 0,
): [number, number] {
  const anchor = offsetFibonacciPosition(lon, lat, age, viewport.zoom || 1, Math.min(cityIndex, 1));
  if (cityIndex <= 1) return anchor;

  const index = cityIndex - 1;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const angle = (index - 1) * goldenAngle - Math.PI / 2;
  const radius = (280 / viewport.zoom) * Math.sqrt(index);
  const [x, y] = viewport.project(anchor);
  const [offsetLon, offsetLat] = viewport.unproject([
    x + radius * Math.cos(angle),
    y + radius * Math.sin(angle),
  ]);
  return [offsetLon, offsetLat];
}

export function offsetCircularPosition(lon:number, lat:number, index:number, totalAtThisPoint = 100) {
  const angle = (index / totalAtThisPoint) * 2 * Math.PI;  // Daire çevresine yay
  const radius = Math.min(0.5, 0.1 + 0.3 / Math.sqrt(totalAtThisPoint));  // Daha az yoğun olan bölgelerde daha geniş dağılır

  const spreadFactor = 0.1;  // İsteğe bağlı artırabilirsin

  const newLon = lon + radius * spreadFactor * Math.cos(angle);
  const newLat = lat + radius * spreadFactor * Math.sin(angle);

  return [newLon, newLat];
}


export function groupBy<T, K extends keyof any>(array: T[], key: (item: T) => K): Record<K, T[]> {
  return array.reduce((result, current) => {
    const k = key(current);
    (result[k] = result[k] || []).push(current);
    return result;
  }, {} as Record<K, T[]>);
}
