import { init, use as registerChartModules } from "echarts/core";
import { BarChart, PieChart } from "echarts/charts";
import { GridComponent, LegendComponent, TooltipComponent, GraphicComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";

registerChartModules([BarChart, PieChart, GridComponent, LegendComponent, TooltipComponent, GraphicComponent, SVGRenderer]);

export const createChart = (element: HTMLElement) => init(element, undefined, { renderer: "svg" });
