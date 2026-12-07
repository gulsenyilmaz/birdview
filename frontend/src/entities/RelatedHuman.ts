import type { Human } from "./Human";
import type { Location } from "./Location";

export interface RelatedHuman extends Omit<Human, "lat" | "lon"> {
    lat: number | null;
    lon: number | null;
    locations: Location[];
    relationship_type_name: string;
    relationship_category_name: string | null;
    start_date: number;
    end_date: number;
    index:number;
}

export function getRelationshipFilterKey(category: string | null, type: string): string {
    return JSON.stringify([category, type]);
}
