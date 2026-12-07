import { IconLayer, LineLayer } from "@deck.gl/layers";
import { TextLayer } from '@deck.gl/layers';
import { CollisionFilterExtension } from "@deck.gl/extensions";
import type { CollisionFilterExtensionProps } from "@deck.gl/extensions";

import type { RelatedHumanEnriched } from "../../../entities/RelatedHumanEnriched";
// import type { Human } from "../../../entities/Human";
import type { Location } from "../../../entities/Location";
import {getColorForRelationType } from "../../../utils/colorUtils";
import { existsThatYear } from "../../../utils/dateUtils"

import { createHumanMovementLayers } from "./humanMovementLayers";




type SelectedHumanLayerParams = {
  processedRelatedHumans: RelatedHumanEnriched[];
  relatedHumanImageUrls: ReadonlyMap<number, string | null>;
  humanLocations: Location[];
  museumsOnly: boolean;
  selectedYear: number;
  portraitSize: number;

  animationProgress: number;

  fontSize: number;
  sizeMinPixels: number;
  sizeMaxPixels: number;
};

export function createSelectedHumanLayers({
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
}: SelectedHumanLayerParams) {
  const layers = [];
  
//   const SCATTER_FACTOR = 0.04 * 111320;

  if (!museumsOnly) {
    layers.push(...createHumanMovementLayers({
      humanLocations,
      selectedYear,
      animationProgress
    }));
  }
  
  layers.push(
    new IconLayer<Location>(
      {
        id: 'IconLayer',
        data: humanLocations,
        getColor: (d: Location) => getColorForRelationType(d.relationship_type_name, existsThatYear(d.start_date, d.end_date, selectedYear)?250:60),
        getIcon: () => 'marker',
        getPosition: (d: Location) => [d.loc_lon, d.loc_lat],
        getSize: 20,
        iconAtlas: 'https://raw.githubusercontent.com/visgl/deck.gl-data/master/website/icon-atlas.png',
        iconMapping: 'https://raw.githubusercontent.com/visgl/deck.gl-data/master/website/icon-atlas.json',
        pickable: true,
        updateTriggers: { getColor: [selectedYear] }
      }
    )
  );

  if (museumsOnly) return layers;

  layers.push(
    new LineLayer<RelatedHumanEnriched>(
        {
          id: 'HumanLineLayer',
          data: processedRelatedHumans,
          
          getColor: (d: RelatedHumanEnriched) => getColorForRelationType(d.relationship_type_name, existsThatYear(d.start_date, d.end_date, selectedYear)?100:50), 
          getSourcePosition: (d: RelatedHumanEnriched) => [d.lon, d.lat],
          getTargetPosition: (d: RelatedHumanEnriched) => [d.lonOffsetSource, d.latOffsetSource],
          getWidth: 1.7,
          pickable: true
    
        }
      )
  );

  const portraitsByPerson = new Map<number, RelatedHumanEnriched & { thumbnailUrl: string; isActive: boolean }>();
  for (const person of processedRelatedHumans) {
    const thumbnailUrl = relatedHumanImageUrls.get(person.id);
    if (!thumbnailUrl) continue;

    const isActive = existsThatYear(
      person.start_date ?? person.birth_date,
      person.end_date ?? person.death_date,
      selectedYear
    );
    const portrait = portraitsByPerson.get(person.id);
    if (!portrait || (isActive && !portrait.isActive)) {
      portraitsByPerson.set(person.id, { ...person, thumbnailUrl, isActive });
    }
  }
  const relatedHumansWithThumbnail = Array.from(portraitsByPerson.values());

  layers.push(
    new IconLayer<(typeof relatedHumansWithThumbnail)[number]>({
      id: 'humans-relatives-thumbnail-layer',
      data: relatedHumansWithThumbnail,
      getIcon: d => ({
        url: d.thumbnailUrl,
        width: 64,
        height: 64,
        mask: false
      }),
      getPosition: d => [d.lonOffsetSource, d.latOffsetSource],
      getSize: portraitSize,
      sizeUnits: 'pixels',
      getColor: d => [255, 255, 255, d.isActive ? 255 : 100],
      pickable: true
    })
  );

  // layers.push(
  //   new TextLayer<RelatedHumanEnriched, CollisionFilterExtensionProps<RelatedHumanEnriched>>({
  //     id: 'humans-relatives-text-layer',
  //     data: processedRelatedHumans,
  //     characterSet: 'auto',
  //     fontSettings: { buffer: 8, sdf: true },

  //     getText: d => {
  //       const diedText =
  //         d.death_date && d.death_date < selectedYear
  //           ? ` (died in ${d.death_date})`
  //           : ' ';
  //       return ` ${d.name}${diedText}`;
  //     },

  //     getPosition: d => [d.lonOffsetSource, d.latOffsetSource],

  //     getColor: d => {
  //       const start = d.start_date ?? d.birth_date;
  //       const end = d.end_date ?? d.death_date;
  //       const isActive = existsThatYear(start, end, selectedYear);
  //       return [250, 250, 250, isActive ? 255 : 70];
  //     },

  //     getSize: d => Math.max(Math.log10(Math.max(d.age, 1)) / 3, 0.2),

  //     sizeScale: fontSize,
  //     sizeMinPixels,
  //     sizeMaxPixels,
  //     maxWidth: 20 * 12,
  //     background: true,

  //     getBackgroundColor: d => {
  //       const start = d.start_date ?? d.birth_date;
  //       const end = d.end_date ?? d.death_date;
  //       const isActive = existsThatYear(start, end, selectedYear);
  //       return getColorForRelationType(d.relationship_type_name, isActive ? 255 : 150);
  //     },

  //     pickable: true,
  //     collisionEnabled: false,
  //     getCollisionPriority: d => Math.max(d.age, 1),

  //     collisionTestProps: {
  //       sizeScale: fontSize,
  //       sizeMaxPixels: sizeMaxPixels*2,
  //       sizeMinPixels: sizeMinPixels 
  //     },

  //     getTextAnchor: 'start',
  //     getAlignmentBaseline: 'center',
  //     extensions: [new CollisionFilterExtension()]
  //   })
  // );

  const filteredLocation = humanLocations.filter(
    (h) =>
      h.start_date <= selectedYear &&
      (!h.end_date || h.end_date >= selectedYear) &&
      selectedYear - h.start_date < 100
  );

  if (filteredLocation.length === 0) {
    return layers;
  }

  layers.push(
      new TextLayer<Location, CollisionFilterExtensionProps<Location>>({
        id: 'humans-locations-text-layer',
        data: filteredLocation,
        characterSet: 'auto',
        fontSettings: { buffer: 8, sdf: true },

        getText: d => ".\n\n\n\n\n\n" +d.name,
        getPosition: d => [d.loc_lon, d.loc_lat],
        getColor: d => getColorForRelationType(d.relationship_type_name,255),
        getSize: () => 0.5,
        sizeScale: fontSize,
        sizeMinPixels,
        sizeMaxPixels,
        maxWidth: 64 * 12,
        background: false,
        getBackgroundColor: d => getColorForRelationType(d.relationship_type_name,255),
        pickable: true,

        collisionEnabled: false,
        getCollisionPriority: () => 1,
        collisionTestProps: {
          sizeScale: fontSize * 2,
          sizeMaxPixels: sizeMaxPixels * 2,
          sizeMinPixels: sizeMinPixels * 2
        },

        getTextAnchor: 'start',
        getAlignmentBaseline: 'center',
        extensions: [new CollisionFilterExtension()]
      })
    );

    
  

  return layers;
}
