"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { ECharts, EChartsCoreOption } from "echarts/core";
import type { Locale } from "@/i18n/config";

export type ChartDatum = { label: string; value: number };
export function DataChart({ title, locale, items, kind = "bar", currency }: {
  title: string; locale: Locale; items: ChartDatum[]; kind?: "bar" | "donut"; currency?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const caption = useId();
  const t = useTranslations("workspaceTools");
  const [state, setState] = useState<"loading" | "ready" | "fallback">("loading");
  const signature = JSON.stringify(items);
  const format = new Intl.NumberFormat(locale, currency ? { style: "currency", currency, currencyDisplay: "code" } : {});
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    let disposed = false;
    let chart: ECharts | undefined;
    let resize: ResizeObserver | undefined;
    let themeObserver: MutationObserver | undefined;
    const scheme = window.matchMedia("(prefers-color-scheme: dark)");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const data = JSON.parse(signature) as ChartDatum[];
    const number = new Intl.NumberFormat(locale, currency ? { style: "currency", currency, currencyDisplay: "code" } : {});
    const update = () => {
      if (!chart) return;
      const css = getComputedStyle(element);
      const token = (name: string) => css.getPropertyValue(name).trim();
      const colors = [token("--color-primary"), token("--color-field"), token("--color-accent")];
      const option: EChartsCoreOption = {
        animation: !motion.matches, animationDuration: 420, animationDurationUpdate: 200,
        color: colors,
        textStyle: { fontFamily: css.fontFamily, color: token("--color-ink") },
        tooltip: { trigger: kind === "bar" ? "axis" : "item", renderMode: "richText", confine: true,
          valueFormatter: (value: unknown) => number.format(Number(value)) },
        ...(kind === "bar" ? {
          grid: { top: 16, bottom: 22, left: 8, right: 24, containLabel: true },
          xAxis: { type: "value", minInterval: currency ? undefined : 1,
            axisLabel: { color: token("--color-muted"), fontSize: 10 },
            splitLine: { lineStyle: { color: token("--color-rule"), type: "dashed" } } },
          yAxis: { type: "category", inverse: true, data: data.map(({ label }) => label),
            axisLine: { show: false }, axisTick: { show: false },
            axisLabel: { color: token("--color-muted"), fontSize: 11, width: 145, overflow: "truncate" } },
          series: [{ type: "bar", data: data.map(({ value }) => value), barMaxWidth: 24,
            itemStyle: { borderRadius: [0, 5, 5, 0] } }],
        } : {
          legend: { bottom: 0, textStyle: { color: token("--color-muted"), fontSize: 11 }, itemWidth: 10, itemHeight: 10 },
          series: [{ type: "pie", radius: ["54%", "74%"], center: ["50%", "43%"], stillShowZeroSum: false,
            label: { show: false }, labelLine: { show: false },
            data: data.map(({ label, value }) => ({ name: label, value })),
            itemStyle: { borderColor: token("--color-surface"), borderWidth: 4, borderRadius: 5 } }],
          graphic: [{ type: "text", left: "center", top: "36%", style: {
            text: number.format(data.reduce((sum, row) => sum + row.value, 0)),
            fontSize: 28, fontWeight: 650, fontFamily: css.fontFamily, fill: token("--color-ink"),
          } }],
        }),
      };
      chart.setOption(option, true);
    };
    void import("./echarts-runtime").then(({ createChart }) => {
      if (disposed) return;
      chart = createChart(element);
      update();
      resize = new ResizeObserver(() => chart?.resize()); resize.observe(element);
      themeObserver = new MutationObserver(update);
      themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      scheme.addEventListener("change", update); motion.addEventListener("change", update);
      setState("ready");
    }).catch(() => { if (!disposed) setState("fallback"); });
    return () => {
      disposed = true; resize?.disconnect(); themeObserver?.disconnect();
      scheme.removeEventListener("change", update); motion.removeEventListener("change", update);
      chart?.dispose();
    };
  }, [signature, kind, locale, currency]);
  return <figure className="data-chart" aria-labelledby={caption} data-chart-state={state}>
    <figcaption id={caption}>{title}</figcaption>
    <div ref={root} className="data-chart-visual" aria-hidden="true" hidden={state === "fallback"} />
    <details className="data-chart-table" open={state === "fallback"}>
      <summary>{t("chartData")}</summary>
      <table><caption className="sr-only">{title}</caption><tbody>
        {items.map(({label,value}, index) => <tr key={label + index}><th scope="row">{label}</th><td>{format.format(value)}</td></tr>)}
      </tbody></table>
    </details>
  </figure>;
}
