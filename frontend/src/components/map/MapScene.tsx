import './MapScene.css';
import React, { useEffect, useState, useMemo } from "react";
import MapControls from "./MapControls";
import Legend, { type LegendProps } from "./Legend";
import type { MapLayerType, MapColorType } from "./MapControls";

import { FlyToInterpolator, WebMercatorViewport } from '@deck.gl/core';

import { DeckGL } from "@deck.gl/react";
import maplibregl from 'maplibre-gl';
import { Map as MapLibreMap } from 'react-map-gl/maplibre';
import {MapView} from '@deck.gl/core';

import type { Location } from "../../entities/Location";
import type { Human } from "../../entities/Human";
import type { RelatedHuman } from "../../entities/RelatedHuman";
import type { HumanEnriched } from "../../entities/HumanEnriched";
import type { RelatedHumanEnriched } from "../../entities/RelatedHumanEnriched";

import type { MilitaryEvent } from "../../entities/MilitaryEvent";

import { isHuman } from "../../utils/typeGuards";
import { resolvePersonImage } from "../../utils/personImage";

import { createMilitaryEventLayers } from "./layers/militaryEventLayers";
import { createHumanLayers } from "./layers/humanLayers";
import { createSelectedHumanLayers } from "./layers/selectedHumanLayers"



import { getColorForGender, getColorForAge, getColorForLabel } from "../../utils/colorUtils";
import { computeBounds, findHumanLocationAtYear, offsetSpiralPositionWithSpacing } from "../../utils/locationUtils"

import {
  createHumanMoves,
  getAnimationState,
} from "./layers/humanMovementLayers";



type ViewStateType = {
  latitude: number;
  longitude: number;
  zoom: number;
  pitch: number;
  bearing: number;
  transitionInterpolator?: FlyToInterpolator;
  transitionDuration?: number | 'auto';
};


const MOVEMENT_DURATION = 1400;
const PROMINENCE_FADE_START_ZOOM = 3;
const PROMINENCE_FADE_END_ZOOM = 8;

const INITIAL_VIEW_STATE: ViewStateType = {
  latitude: 20,
  longitude: 0,
  zoom: 0.9,
  pitch: 0,
  bearing: 0,
};

const MAP_STYLE = 'https://basemaps.cartocdn.com/gl/positron-nolabels-gl-style/style.json';


interface MapSceneProps {

  humanLocations:Location[];
  humans:Human[];
  humanRelations:RelatedHuman[];
  legend?: LegendProps;
  militaryEvents:MilitaryEvent[];
  selectedYear:number;
  setSelectedObject: (obj: any) => void;
  selectedObject:any;
  
  detailMode:Boolean;
  showEvents: boolean;
  showHumans: boolean;
  museumsOnly: boolean;
  manualMode:boolean;
  setManualMode:(obj: boolean) => void
}

const MapScene: React.FC<MapSceneProps> = ({
                                              humanLocations,
                                              humans,
                                              humanRelations,
                                              legend,
                                              militaryEvents,
                                              selectedYear,
                                              setSelectedObject,
                                              selectedObject,
                                              detailMode,
                                              showEvents,
                                              showHumans,
                                              museumsOnly,
                                              manualMode,
                                              setManualMode
                                            }) => {

  const [viewState, setViewState] = useState(INITIAL_VIEW_STATE); 
  const [viewportSize, setViewportSize] = useState({ width: 1, height: 1 });
  const [processedHumans, setProcessedHumans] = useState<HumanEnriched[]>([]);
  const selectedHuman = isHuman(selectedObject);
  const positionedRelatedHumans = useMemo(() => {
    if (!selectedHuman) return [];

    return humanRelations.flatMap(person => {
      if (person.birth_date > selectedYear) return [];

      const location = findHumanLocationAtYear(person.locations ?? [], selectedYear);
      const lon = location?.loc_lon ?? person.lon;
      const lat = location?.loc_lat ?? person.lat;
      if (lon == null || lat == null || !Number.isFinite(lon) || !Number.isFinite(lat)) return [];

      return [{ ...person, lon, lat }];
    });
  }, [selectedHuman, humanRelations, selectedYear]);
  const [relatedHumanImageUrls, setRelatedHumanImageUrls] = useState<ReadonlyMap<number, string | null>>(() => new Map());

  useEffect(() => {
    let active = true;
    const people = new Map(humanRelations.map(person => [person.id, person]));

    void Promise.all(Array.from(people.values(), async person => {
      const url = await resolvePersonImage(person.name, person.img_url);
      return [person.id, url] as const;
    })).then(entries => {
      if (active) {
        setRelatedHumanImageUrls(new Map(entries));
      }
    });

    return () => { active = false; };
  }, [humanRelations]);
  
 
  // const [selectedLayerType, setSelectedLayerType] = useState<'arc' | 'text' | 'circle'>('text');
  // const [colorFilterType, setColorFilterType] = useState<"gender" | "age" | "nationality">("nationality");
  const [selectedLayerType, setSelectedLayerType] =
  useState<MapLayerType>("text");

  const [colorFilterType, setColorFilterType] =
    useState<MapColorType>("nationality");

  const [identifierThreshold, setIdentifierThreshold] = useState(30);



  const maxHumanIdentifiers = useMemo(
    () =>
      humans.reduce(
        (maximum, human) =>
          Math.max(maximum, human.num_of_identifiers ?? 0),
        0
      ),
    [humans]
  );
  // Slider en az 100'e uzanır ve kullanıcının seçtiği değeri kapsar.
  const maxIdentifierThreshold = Math.max(100, identifierThreshold, maxHumanIdentifiers);
  const zoomThresholdFactor = Math.max(0, Math.min(1,
    (PROMINENCE_FADE_END_ZOOM - viewState.zoom) /
      (PROMINENCE_FADE_END_ZOOM - PROMINENCE_FADE_START_ZOOM)
  ));
  const effectiveIdentifierThreshold =
    humans.length > 0 && humans.length < 100 && maxHumanIdentifiers <= identifierThreshold
      ? 0
      : Math.ceil(identifierThreshold * zoomThresholdFactor);


  useEffect(() => {
    if(showHumans){
      const viewport = new WebMercatorViewport({ ...viewState, ...viewportSize });
      const enrichedHumans: HumanEnriched[] = humans.filter(h =>
        effectiveIdentifierThreshold === 0 ||
        h.birth_date < 1700 ||
        (h.num_of_identifiers ?? 0) > effectiveIdentifierThreshold
      ).map((h) => {
          const age = selectedYear - h.birth_date;
          const seed = h.id % 10;
          let fillColor: [number, number, number, number];
          let fillTColor: [number, number, number, number];
          const [lonOffsetSource, latOffsetSource] = offsetSpiralPositionWithSpacing(
            h.lon, h.lat, age, viewport, h.city_index,
          );
          let lonOffsetTarget = lonOffsetSource + seed;
          let latOffsetTarget = latOffsetSource + seed;
          
          switch (colorFilterType) {
            case "gender":
              fillColor = getColorForGender(h.gender, 250);
              fillTColor = getColorForGender(h.gender, 0);
              break;
            case "nationality":
              fillColor = getColorForLabel(h.nationality || "", 255);
              fillTColor = getColorForLabel(h.nationality || "", 0);
              break;
            case "age":
            default:
              fillColor = getColorForAge(age, 200);
              fillTColor = getColorForAge(age, 0);
              break;
          }

          return {
            ...h,
            age,
            fillColor,
            fillTColor,
            lonOffsetSource,
            latOffsetSource,
            lonOffsetTarget,
            latOffsetTarget
          };
        });

        setProcessedHumans(enrichedHumans);
      }

  }, [showHumans, humans, selectedYear, colorFilterType, viewState, viewportSize, effectiveIdentifierThreshold]);

  const portraitSize = Math.min(64, 28 + Math.max(0, viewState.zoom - 1) * 8);
  const processedRelatedHumans = useMemo<RelatedHumanEnriched[]>(() => {
    if (!positionedRelatedHumans.length) return [];

    const viewport = new WebMercatorViewport({ ...viewState, ...viewportSize });
    const portraitPositions = new Map<number, [number, number]>();
    const occupied: [number, number][] = [];
    const spacing = portraitSize + 6;

    const orderedPeople = [...positionedRelatedHumans].sort((a, b) => a.id - b.id);
    for (const person of orderedPeople) {
      if (portraitPositions.has(person.id) || !relatedHumanImageUrls.get(person.id)) continue;

      const [anchorX, anchorY] = viewport.project([person.lon, person.lat]);
      if (!Number.isFinite(anchorX) || !Number.isFinite(anchorY)) continue;

      const angle = person.id * Math.PI * (3 - Math.sqrt(5));
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      let distance = 20;
      let x = anchorX + distance * dx;
      let y = anchorY + distance * dy;

      while (occupied.some(([otherX, otherY]) =>
        Math.abs(x - otherX) < spacing && Math.abs(y - otherY) < spacing
      )) {
        distance += 8;
        x = anchorX + distance * dx;
        y = anchorY + distance * dy;
      }

      const [lon, lat] = viewport.unproject([x, y]);
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;

      occupied.push([x, y]);
      portraitPositions.set(person.id, [lon, lat]);
    }

    return positionedRelatedHumans.map(person => {
      const age = Math.min(selectedYear, person.death_date ?? selectedYear) - person.birth_date;
      const [lonOffsetSource, latOffsetSource] = portraitPositions.get(person.id) ?? [person.lon, person.lat];
      return { ...person, age, lonOffsetSource, latOffsetSource };
    });
  }, [positionedRelatedHumans, relatedHumanImageUrls, selectedYear, portraitSize, viewState, viewportSize]);
 
  const [animationProgress, setAnimationProgress] = useState(0);

const currentYearMoves = useMemo(() => {
  if (!selectedHuman || museumsOnly) return [];

  return createHumanMoves(humanLocations).filter(
    move => move.year === selectedYear
  );
}, [selectedHuman, museumsOnly, humanLocations, selectedYear]);

useEffect(() => {
  setAnimationProgress(0);

  if (currentYearMoves.length === 0) return;

  let frameId: number;

  // Her hareket için ayrı 1400 ms.
  const duration =
    currentYearMoves.length * MOVEMENT_DURATION;

  const start = performance.now();

  const animate = (now: number) => {
    const progress = Math.min(
      (now - start) / duration,
      1
    );

    setAnimationProgress(progress);

    if (progress < 1) {
      frameId = requestAnimationFrame(animate);
    }
  };

  frameId = requestAnimationFrame(animate);

  return () => {
    cancelAnimationFrame(frameId);
  };
}, [currentYearMoves]);

const { currentMove } = getAnimationState(
  currentYearMoves,
  animationProgress
);

  useEffect(() => {
  if (manualMode) return;

  const combinedLocations: {
    lon: number;
    lat: number;
  }[] = [];

  if (currentMove) {
    // Kamera yalnızca animasyondaki iki durağı kapsar.
    combinedLocations.push(
      {
        lon: currentMove.from.loc_lon,
        lat: currentMove.from.loc_lat,
      },
      {
        lon: currentMove.to.loc_lon,
        lat: currentMove.to.loc_lat,
      }
    );
  } else {
    // Bu yılda hareket yoksa mevcut genel görünümü kullan.
    if (showHumans) {
      combinedLocations.push(
        ...humans.map(h => ({
          lon: h.lon,
          lat: h.lat,
        }))
      );
    }

    if (selectedHuman) {
      combinedLocations.push(
        ...positionedRelatedHumans.map(h => ({
          lon: h.lon,
          lat: h.lat,
        })),
        ...humanLocations.map(location => ({
          lon: location.loc_lon,
          lat: location.loc_lat,
        }))
      );
    }

    if (showEvents) {
      combinedLocations.push(
        ...militaryEvents.map(event => ({
          lon: event.lon,
          lat: event.lat,
        }))
      );
    }
  }

  const validLocations = combinedLocations.filter(
    location =>
      Number.isFinite(location.lon) &&
      Number.isFinite(location.lat)
  );

  const { centerLon, centerLat, zoom } = computeBounds(
    validLocations,
    detailMode
  );

  // Her hareket MOVEMENT_DURATION kadar sürer.
  // Kamera geçişini bir hareketin süresinden kısa tut.
  const movementTransitionDuration = Math.min(
    450,
    MOVEMENT_DURATION / 2
  );

  setViewState(previous => ({
    ...previous,
    longitude: centerLon,
    latitude: centerLat,
    zoom,
    transitionInterpolator: new FlyToInterpolator({
      speed: 2,
    }),
    transitionDuration: currentMove
      ? movementTransitionDuration
      : "auto",
  }));
}, [
  currentMove,
  currentYearMoves.length,
  selectedHuman,
  humans,
  positionedRelatedHumans,
  humanLocations,
  militaryEvents,
  detailMode,
  showHumans,
  showEvents,
  manualMode,
]);


const layers = useMemo(() => {

  const layersArray:any[] = [];
  const fontSize = 32;
  const scale = 2 ** viewState.zoom;
  const sizeMaxPixels = (scale / 3) * fontSize;
  const sizeMinPixels = Math.min(scale / 1000, 0.5) * fontSize;
   
  if (showEvents) {
    layersArray.push(
      ...createMilitaryEventLayers({
        militaryEvents,
        selectedYear,
        zoom: viewState.zoom,
        fontSize,
        sizeMinPixels,
        sizeMaxPixels
      })
    );
  }

  if(isHuman(selectedObject)){

    layersArray.push(
      ...createSelectedHumanLayers({
          processedRelatedHumans,
          relatedHumanImageUrls,
          humanLocations,
          museumsOnly,
          selectedYear,
          portraitSize,
          animationProgress,
          fontSize,
          sizeMinPixels,
          sizeMaxPixels
        })
    );

  }

  if (showHumans && !isHuman(selectedObject)) {
    layersArray.push(
      ...createHumanLayers({
        processedHumans,
        selectedLayerType,
        zoom: viewState.zoom,
        fontSize,
        sizeMinPixels,
        sizeMaxPixels
      })
    );
  }

  return layersArray;

}, [selectedObject, selectedYear, showEvents, showHumans, museumsOnly, humanLocations, animationProgress, processedRelatedHumans, relatedHumanImageUrls, processedHumans, viewState.zoom, portraitSize, selectedLayerType,  militaryEvents]);

  return (
  <div className="map-scene-root">
    <div className="map-canvas">
      <DeckGL
          width="100%"
          height="100%"
            views={new MapView({repeat: false})}
            layers={layers}
            viewState={viewState}
            onResize={setViewportSize}
            onViewStateChange={( obj :any) => {
              
              setViewState(
                obj.viewState
              );

            }}
            
            controller={true}
            
            getTooltip={({ object }) =>
                      object ? {
                        text: `${object.tooltip_text? object.tooltip_text :object.name?object.name:object.title }`,
                        style: { fontSize: "14px", color: "white" }
                      } : null
                    }
                    
            
            onClick={({ object }) => {
                if (object) {
                  
                  // setManualMode(true);
                  setSelectedObject(object);
                }
            }}
            onDragStart={({ object }) => {
                  
                console.log("onDragStart object:",object);
                setManualMode(true);
            }}
            

            >
            <MapLibreMap
              
              id="map"
              mapLib={maplibregl}
              mapStyle={MAP_STYLE}
            />
         
      </DeckGL>
    </div>
    <MapControls
        manualMode={manualMode}
        setManualMode={setManualMode}
        showHumanControls={showHumans && !detailMode}
        selectedLayerType={selectedLayerType}
        setSelectedLayerType={setSelectedLayerType}
        colorFilterType={colorFilterType}
        setColorFilterType={setColorFilterType}
        identifierThreshold={identifierThreshold}
        effectiveIdentifierThreshold={effectiveIdentifierThreshold}
        setIdentifierThreshold={setIdentifierThreshold}
        maxIdentifierThreshold={maxIdentifierThreshold}
      />
    {legend && <Legend {...legend} />}
  </div>
  );
};

export default MapScene;
