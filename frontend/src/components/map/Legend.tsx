import { useMemo } from "react";
import { getRelationshipFilterKey, type RelatedHuman } from "../../entities/RelatedHuman";
import { getCvLocationFilterKey, type Location } from "../../entities/Location";
import { getColorForRelationTypeString } from "../../utils/colorUtils";
import "./Legend.css";

export interface LegendProps {
  relations: readonly RelatedHuman[];
  locations: readonly Location[];
  hiddenTypes: ReadonlySet<string>;
  onToggleTypes: (keys: readonly string[]) => void;
}

function LegendOption({ type, checked, onChange }: {
  type: string;
  checked: boolean;
  onChange: () => void;
}) {
  const color = getColorForRelationTypeString(type);
  return (
    <label className="map-legend-option">
      <input
        className="map-legend-type-checkbox"
        type="checkbox"
        checked={checked}
        onChange={onChange}
        style={{ color }}
      />
      <span>{type.replaceAll("_", " ")}</span>
    </label>
  );
}

export default function Legend({ relations, locations, hiddenTypes, onToggleTypes }: LegendProps) {
  const categories = useMemo(() => {
    const groups = new Map<string | null, Set<string>>();
    for (const relation of relations) {
      const category = relation.relationship_category_name;
      let types = groups.get(category);
      if (!types) {
        types = new Set();
        groups.set(category, types);
      }
      types.add(relation.relationship_type_name);
    }
    return Array.from(groups, ([category, types]) => ({ category, types: [...types].sort() }))
      .sort((a, b) => (a.category ?? "Uncategorized").localeCompare(b.category ?? "Uncategorized"));
  }, [relations]);
  const locationTypes = useMemo(
    () => [...new Set(locations.map(location => location.relationship_type_name))].sort(),
    [locations]
  );

  if (!categories.length && !locationTypes.length) return null;

  return (
    <aside className="map-legend" aria-label="Map legend">
      <div className="map-legend-content">
        {locationTypes.length > 0 && (
          <fieldset>
            <legend className="map-legend-heading">CV</legend>
            {locationTypes.map(type => {
              const key = getCvLocationFilterKey(type);
              return <LegendOption key={key} type={type} checked={!hiddenTypes.has(key)} onChange={() => onToggleTypes([key])} />;
            })}
          </fieldset>
        )}
        {categories.length > 0 && <h2 className="map-legend-heading">Relationships</h2>}
        {categories.map(({ category, types }) => {
          const options = types.map(type => ({ type, key: getRelationshipFilterKey(category, type) }));
          const selectedCount = options.filter(({ key }) => !hiddenTypes.has(key)).length;
          const allSelected = selectedCount === options.length;

          return (
            <fieldset key={JSON.stringify(category)}>
              <legend>
                <label className="map-legend-option">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    ref={input => {
                      if (input) input.indeterminate = selectedCount > 0 && !allSelected;
                    }}
                    onChange={() => onToggleTypes(options.map(({ key }) => key))}
                  />
                  <span>{category?.replaceAll("_", " ") ?? "Uncategorized"}</span>
                </label>
              </legend>
              {options.map(({ key, type }) => (
                <LegendOption key={key} type={type} checked={!hiddenTypes.has(key)} onChange={() => onToggleTypes([key])} />
              ))}
            </fieldset>
          );
        })}
      </div>
    </aside>
  );
}
