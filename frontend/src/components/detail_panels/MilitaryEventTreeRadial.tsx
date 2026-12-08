import { useLayoutEffect, useMemo, useRef } from "react";
import * as d3 from "d3";
import { getStatusColorForMilitaryEvents } from "../../utils/colorUtils";
import { buildMilitaryEventTree, type EventNode, type MilitaryEventTreeProps } from "./militaryEventTreeData";

export default function MilitaryEventTreeRadial({
  selectedYear,
  militaryEvents,
  setSelectedObject,
}: MilitaryEventTreeProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const tree = useMemo(
    () => buildMilitaryEventTree(militaryEvents, selectedYear),
    [militaryEvents, selectedYear]
  );

  useLayoutEffect(() => {
    if (!tree || !svgRef.current) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();

    const hierarchy = d3.hierarchy(tree);
    const fullCircle = 2 * Math.PI;
    const radius = Math.max(hierarchy.height * 80, hierarchy.leaves().length * 18 / fullCircle);
    const root = d3.tree<EventNode>()
      .size([fullCircle, radius])
      .separation((a, b) => (a.parent === b.parent ? 1 : 2) / a.depth)(hierarchy);
    const drawing = svg.append("g").attr("font-family", "Arial, sans-serif");

    const link = d3.linkRadial<d3.HierarchyPointLink<EventNode>, d3.HierarchyPointNode<EventNode>>()
      .angle(point => point.x)
      .radius(point => point.y);

    drawing.selectAll("path")
      .data(root.links())
      .join("path")
      .attr("d", link)
      .attr("fill", "none")
      .attr("stroke", edge => getStatusColorForMilitaryEvents(edge.target.data.status))
      .attr("stroke-width", edge => edge.target.data.status === "ongoing" ? 2 : 1.2)
      .attr("opacity", edge => edge.target.data.status === "ongoing" ? 1 : 0.35);

    const nodes = drawing.selectAll(".node")
      .data(root.descendants())
      .join("g")
      .attr("class", "node")
      .attr("transform", point => `translate(${d3.pointRadial(point.x, point.y)})`)
      .attr("cursor", "pointer")
      .on("click", (_, point) => setSelectedObject(point.data.event));

    nodes.append("circle")
      .attr("r", point => point.depth === 0 ? 6 : 4)
      .attr("fill", point => getStatusColorForMilitaryEvents(point.data.status));

    nodes.append("title").text(point => point.data.event.name);

    nodes.append("text")
      .attr("transform", point => {
        if (point.depth === 0) return null;
        const angle = point.x * 180 / Math.PI;
        return `rotate(${angle - (point.x >= Math.PI ? 270 : 90)})`;
      })
      .attr("x", point => point.depth === 0 || point.x < Math.PI ? 9 : -9)
      .attr("dy", "0.32em")
      .attr("text-anchor", point => point.depth === 0 || point.x < Math.PI ? "start" : "end")
      .attr("fill", point => getStatusColorForMilitaryEvents(point.data.status))
      .attr("font-size", 10)
      .attr("font-weight", point => point.data.status === "ongoing" ? "bold" : "normal")
      .attr("stroke", "#e2e7e5")
      .attr("stroke-width", 2)
      .attr("paint-order", "stroke")
      .text(point => {
        const name = point.data.event.name;
        return name.length > 26 ? `${name.slice(0, 25)}…` : name;
      });

    const bounds = drawing.node()?.getBBox();
    if (!bounds) return;

    const padding = 12;
    const width = Math.ceil(bounds.width + padding * 2);
    const height = Math.ceil(bounds.height + padding * 2);
    svg
      .attr("viewBox", `${bounds.x - padding} ${bounds.y - padding} ${width} ${height}`)
      .attr("width", width)
      .attr("height", height);
  }, [tree, setSelectedObject]);

  return tree ? (
    <svg className="military_event_tree military_event_tree--radial" preserveAspectRatio="xMidYMid meet" ref={svgRef} />
  ) : null;
}
