import { useLayoutEffect, useMemo, useRef } from "react";
import { getStatusColorForMilitaryEvents } from "../../utils/colorUtils";
import * as d3 from "d3";

import { buildMilitaryEventTree, type EventNode, type MilitaryEventTreeProps } from "./militaryEventTreeData";

export default function MilitaryEventTreeHorizontal({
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

    const root = d3.tree<EventNode>().nodeSize([30, 82])(d3.hierarchy(tree));
    const nodes = root.descendants();
    const drawing = svg.append("g").attr("font-family", "Arial, sans-serif");

    const link = d3.linkVertical<d3.HierarchyPointLink<EventNode>, d3.HierarchyPointNode<EventNode>>()
      .x(point => point.x)
      .y(point => -point.y);

    drawing.selectAll("path")
      .data(root.links())
      .join("path")
      .attr("d", link)
      .attr("fill", "none")
      .attr("stroke", edge => getStatusColorForMilitaryEvents(edge.target.data.status))
      .attr("stroke-width", edge => edge.target.data.status === "ongoing" ? 2 : 1.2)
      .attr("opacity", edge => edge.target.data.status === "ongoing" ? 1 : 0.35);

    const node = drawing.selectAll(".node")
      .data(nodes)
      .join("g")
      .attr("class", "node")
      .attr("transform", point => `translate(${point.x},${-point.y})`)
      .attr("cursor", "pointer")
      .on("click", (_, point) => setSelectedObject(point.data.event));

    node.append("circle")
      .attr("r", 5)
      .attr("fill", point => getStatusColorForMilitaryEvents(point.data.status));

    node.append("title").text(point => point.data.event.name);

    node.append("text")
      .attr("transform", point => point.children ? "translate(8,16)" : "rotate(-90) translate(9,3)")
      .attr("fill", point => getStatusColorForMilitaryEvents(point.data.status))
      .attr("font-size", point => point.data.status === "ongoing" ? 10 : 9)
      .attr("font-weight", point => point.data.status === "ongoing" ? "bold" : "normal")
      .attr("stroke", "#cbccceff")
      .attr("paint-order", "stroke")
      .text(point => point.data.event.name.toLocaleUpperCase())
      .each(function (point, index) {
        const neighbor = nodes[index + 1];
        const availableWidth = point.children && neighbor?.depth === point.depth
          ? Math.min(120, neighbor.x - point.x - 12)
          : 120;
        let label = this.textContent ?? "";
        while (label.length > 1 && this.getComputedTextLength() > availableWidth) {
          label = label.slice(0, -1);
          this.textContent = label + "…";
        }
      });

    const bounds = drawing.node()?.getBBox();
    if (!bounds) return;

    const padding = 10;
    const width = Math.ceil(bounds.width + padding * 2);
    const height = Math.ceil(bounds.height + padding * 2);
    svg
      .attr("viewBox", `${bounds.x - padding} ${bounds.y - padding} ${width} ${height}`)
      .attr("width", width)
      .attr("height", height)
      .style("min-width", `${Math.ceil(width * 0.8)}px`);
  }, [tree, setSelectedObject]);

  return tree ? <svg className="military_event_tree" ref={svgRef} /> : null;
}
