import type { RelatedHuman } from "./RelatedHuman";

export interface RelatedHumanEnriched extends RelatedHuman {
  lat: number;
  lon: number;
  age: number;
  lonOffsetSource:number;
  latOffsetSource:number;

}
