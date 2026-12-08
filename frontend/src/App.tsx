import "./App.css"; // Import your CSS file
import LoadingOverlay from './components/LoadingOverlay'
import { useEffect, useState, useMemo, useRef } from "react";

import { getRelationshipFilterKey, type RelatedHuman } from "./entities/RelatedHuman";
import { getCvLocationFilterKey } from "./entities/Location";
import type { Movement } from "./entities/Movement";
import type { Nationality } from "./entities/Nationality";
import type { Gender } from "./entities/Gender";
import type { Occupation } from "./entities/Occupation";
import type { Collection } from "./entities/Collection";

import { useHumanLayer } from "./layers/useHumanLayer";
import { useMilitaryEventLayer } from "./layers/useMilitaryEventLayer";
import { useWorkLayer} from "./layers/useWorkLayer"

import { unionRanges } from "./utils/dateUtils";
import { useAppSelection, type SelectedObject } from "./hooks/useAppSelection";

import BottomTimelineSection from "./components/BottomTimelineSection";
import AppPanels from "./components/AppPanels";
import MapScene from "./components/map/MapScene";

const noHiddenLegendTypes: ReadonlySet<string> = new Set();
const defaultWindowRange: [number, number] = [0, 2026];

function App() {
  
  const [isInitiated, setIsInitiated] = useState(false);
  
  const backendUrl = import.meta.env.VITE_BACKEND_URL;
  

  const [selectedYear, setSelectedYear] = useState<number>(100);
  const [selectedObject, setSelectedObject] = useState<SelectedObject>(null);
  const detailMode = !!selectedObject;
  
  const [selectedOccupation, setSelectedOccupation] = useState<Occupation| null>(null);
  const [selectedGender, setSelectedGender] = useState<Gender| null>(null);
  const [selectedNationality, setSelectedNationality] = useState<Nationality| null>(null);
  const [selectedCollection, setSelectedCollection] = useState<Collection | null>(null);

  const [overviewWindowRange, setOverviewWindowRange] = useState(defaultWindowRange);
  const [detailWindowRange, setDetailWindowRange] = useState(defaultWindowRange);
  const windowRange = detailMode ? detailWindowRange : overviewWindowRange;
  const setWindowRange = detailMode ? setDetailWindowRange : setOverviewWindowRange;
  const overviewFilters = [
    selectedOccupation?.id,
    selectedGender?.id,
    selectedNationality?.id,
    selectedCollection?.id,
  ];
  const overviewFilterKey = overviewFilters.join(":");
  const hasOverviewFilters = overviewFilters.some(id => id != null);
  const overviewRangeFilter = useRef<{ key: string; autoFit: boolean } | null>(null);
  const [movements, setMovements] = useState<Movement[]>([]); 
  const [humanRelations, setHumanRelations] = useState<RelatedHuman[]>([]);
  const [hiddenLegendTypesByPerson, setHiddenLegendTypesByPerson] = useState(
    () => new Map<number, ReadonlySet<string>>()
  );
  

  const [showHumans, setShowHumans] = useState(true);
  const [showEvents, setShowEvents] = useState(false);
  const [showEventDetails, setShowEventDetails] = useState(false);
  // const [showDisasters, setShowDisasters] = useState(false);


  const {
    manualMode,
    setManualMode,
    selectedHuman,
    selectedLocation,
    selectedMilitaryEvent,
    selectedMovement,
    humanLocations,
    setHumanLocations
  } = useAppSelection(
    selectedObject
  );
  const museumsOnly = selectedHuman != null && humanLocations.some(
    location => location.relationship_type_name === "has_works_in"
  );
  const selectedHumanId = selectedHuman?.id;
  const hiddenLegendTypes = (selectedHumanId == null
    ? undefined
    : hiddenLegendTypesByPerson.get(selectedHumanId)) ?? noHiddenLegendTypes;
  const visibleHumanRelations = useMemo(() => {
    if (!hiddenLegendTypes.size) return humanRelations;
    return humanRelations.filter(relation => !hiddenLegendTypes.has(getRelationshipFilterKey(
      relation.relationship_category_name, relation.relationship_type_name
    )));
  }, [humanRelations, hiddenLegendTypes]);
  const visibleHumanLocations = useMemo(() => {
    if (museumsOnly || !hiddenLegendTypes.size) return humanLocations;
    return humanLocations.filter(location => !hiddenLegendTypes.has(getCvLocationFilterKey(
      location.relationship_type_name
    )));
  }, [humanLocations, hiddenLegendTypes, museumsOnly]);

  const toggleLegendTypes = (keys: readonly string[]) => {
    if (selectedHumanId == null) return;
    setHiddenLegendTypesByPerson(previous => {
      const next = new Map(previous);
      const hidden = new Set(previous.get(selectedHumanId));
      const show = keys.some(key => hidden.has(key));
      for (const key of keys) {
        if (show) hidden.delete(key);
        else hidden.add(key);
      }
      if (hidden.size) next.set(selectedHumanId, hidden);
      else next.delete(selectedHumanId);
      return next;
    });
  };

  const humanLayer = useHumanLayer({
    active: showHumans, // şimdilik hep açık
    backendUrl,
    filters: {
      human_id: selectedHuman?.id,
      occupation_id: selectedOccupation?.id,
      gender_id: selectedGender?.id,
      nationality_id: selectedNationality?.id,
      movement_id: selectedMovement?.id,
      collection_id: selectedCollection?.id,
      location_id: selectedLocation?.id,
      relationship_type_name: selectedLocation?.relationship_type_name,
    },
    selectedYear,
  });

  const militaryLayer = useMilitaryEventLayer({
    active: showEvents, 
    backendUrl,
    filters: {
      military_event_depth_index: selectedMilitaryEvent?.depth_index,
    },
    selectedYear,
  });

  const workLayer = useWorkLayer({
    active: selectedHuman != null, 
    backendUrl,
    filters: {
      human_id: selectedHuman?.id,
    },
    selectedYear,
  });

  const activeFullRange = useMemo(
    () =>
      unionRanges([
        humanLayer.fullRange,
        showEvents ? militaryLayer.fullRange : null,
        // workLayer.fullRange,
      ]),
    [humanLayer.fullRange, militaryLayer.fullRange, showEvents]
  );


  useEffect(() => {
    if (detailMode) {
      // Keep the overview window when its data reloads after closing a detail.
      if (overviewRangeFilter.current) overviewRangeFilter.current.autoFit = false;
      return;
    }

    if (overviewRangeFilter.current?.key !== overviewFilterKey) {
      overviewRangeFilter.current = { key: overviewFilterKey, autoFit: hasOverviewFilters };
      if (!hasOverviewFilters) setOverviewWindowRange(defaultWindowRange);
    }

    if (overviewRangeFilter.current.autoFit) {
      setShowHumans(true);
      setOverviewWindowRange(humanLayer.fullRange);
    }
  }, [detailMode, overviewFilterKey, hasOverviewFilters, humanLayer.fullRange]);

  useEffect(() => {
    if (!detailMode) return;

    if (selectedHuman) {
      setDetailWindowRange(humanLayer.fullRange);
    } else if (selectedLocation) {
      setShowHumans(true);
      setDetailWindowRange(humanLayer.fullRange);
    } else if (selectedMilitaryEvent) {
      setShowEventDetails(true);
      setDetailWindowRange(militaryLayer.fullRange);
    } else if (selectedMovement) {
      setDetailWindowRange([
        selectedMovement.start_date ?? humanLayer.fullRange[0],
        selectedMovement.end_date ?? humanLayer.fullRange[1],
      ]);
    }
  }, [
    detailMode,
    selectedHuman,
    selectedLocation,
    selectedMilitaryEvent,
    selectedMovement,
    humanLayer.fullRange,
    militaryLayer.fullRange,
  ]);

  return (
    <div className="app-container">
      <div className="main-content">
        {!isInitiated && 
          <LoadingOverlay 
            humanDataLoading={humanLayer.loadingHumans}
            eventDataLoading={militaryLayer.loadingEvents}
            onInitialize={() => {
              setIsInitiated(true);
            }
          } />
          }
          <div className="scene">

            <div className="map-shell">
              <MapScene
                humanLocations={visibleHumanLocations}
                humans={humanLayer.filteredHumans}
                militaryEvents={militaryLayer.filteredMilitaryEvents}
                humanRelations={visibleHumanRelations}
                legend={selectedHuman && !museumsOnly ? {
                  relations: humanRelations,
                  locations: humanLocations,
                  hiddenTypes: hiddenLegendTypes,
                  onToggleTypes: toggleLegendTypes,
                } : undefined}
                selectedYear={selectedYear}
                setSelectedObject={setSelectedObject}
                selectedObject={selectedObject}
                detailMode={detailMode}
                showEvents={showEvents && !museumsOnly}
                showHumans={showHumans && !museumsOnly}
                museumsOnly={museumsOnly}
                manualMode={manualMode}
                setManualMode={setManualMode}
              />
            </div>
          </div>
          <div className="overlay-layer">
            <AppPanels
              selectedYear={selectedYear}
              setSelectedYear={setSelectedYear}
              activeFullRange={activeFullRange}
              windowRange={windowRange}
              setWindowRange={setWindowRange}
              detailMode={detailMode}
              setDetailMode={(value) => {
                if (!value) {
                  setShowHumans(true);
                  setSelectedObject(null);
                }
              }}
              isInitiated={isInitiated}
              selectedObject={selectedObject}
              setSelectedObject={setSelectedObject}
              selectedHuman={selectedHuman}
              selectedLocation={selectedLocation}
              selectedMilitaryEvent={selectedMilitaryEvent}
              selectedMovement={selectedMovement}
              setHumanLocations={setHumanLocations}
              setHumanRelations={setHumanRelations}
              selectedOccupation={selectedOccupation}
              selectedGender={selectedGender}
              selectedNationality={selectedNationality}
              selectedCollection={selectedCollection}
              setSelectedOccupation={setSelectedOccupation}
              setSelectedGender={setSelectedGender}
              setSelectedNationality={setSelectedNationality}
              setSelectedCollection={setSelectedCollection}
              backendUrl={backendUrl}
              movements={movements}
              setMovements={setMovements}
              filteredHumans={humanLayer.filteredHumans}
              // filteredMilitaryEvents={militaryLayer.filteredMilitaryEvents}
              setManualMode={setManualMode}
            />
            
            <BottomTimelineSection
              selectedYear={selectedYear}
              setSelectedYear={setSelectedYear}
              activeFullRange={activeFullRange}
              windowRange={windowRange}
              setWindowRange={setWindowRange}
              // detailMode={detailMode}
              humanRelations={visibleHumanRelations}
              humanLocations={visibleHumanLocations}
              museumsOnly={museumsOnly}
              movements={movements}
              selectedObject={selectedObject}
              setSelectedObject={setSelectedObject}
              setManualMode={setManualMode}
              selectedMilitaryEvent={selectedMilitaryEvent}
              selectedHuman={selectedHuman}
              selectedLocation={selectedLocation}
              filteredHumans={humanLayer.filteredHumans}
              showHumans={showHumans}
              setShowHumans={setShowHumans}
              showEvents={showEvents}
              setShowEvents={setShowEvents}
              showEventDetails={showEventDetails}
              setShowEventDetails = {setShowEventDetails}
              // showDisasters={showDisasters}
              // setShowDisasters={setShowDisasters}
              filteredWorks={workLayer.filteredWorks}
              militaryEvents={militaryLayer.militaryEvents}
              workCounts={workLayer.workCounts}
              humanAliveCounts={humanLayer.aliveCounts}
              militaryEventCounts={militaryLayer.eventCounts}
            />
            
          </div>
        </div>
    </div>
  );
    
}

export default App;
