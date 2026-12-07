export interface Location {
  id: number;
  qid: string;
  name: string;
  loc_lat: number;
  loc_lon: number;
  start_date: number;
  end_date: number;
  relationship_type_name: string;
  visit_order?: number | null;
            
}

export function getCvLocationFilterKey(type: string): string {
  return `cv:${type}`;
}
