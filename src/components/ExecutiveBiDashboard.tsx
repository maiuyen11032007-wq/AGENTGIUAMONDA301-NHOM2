"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Chart,
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  DoughnutController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  Filler,
} from "chart.js";
import {
  ArrowDownRight,
  ArrowUpDown,
  ArrowUpRight,
  BarChart3,
  Filter,
  RotateCcw,
  Search,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
} from "lucide-react";

Chart.register(
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  DoughnutController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  Filler
);

const PALETTE = [
  "#2563eb", // Blue
  "#10b981", // Emerald
  "#f59e0b", // Amber
  "#ef4444", // Rose
  "#8b5cf6", // Violet
  "#06b6d4", // Cyan
  "#ec4899", // Pink
  "#64748b", // Slate
];

const fmtVND = (v: number | null | undefined) =>
  v === null || v === undefined || Number.isNaN(v)
    ? "NA"
    : `${Math.round(v).toLocaleString("vi-VN")} VNĐ`;

const fmtShortVND = (v: number) => {
  const abs = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(1)} tỷ`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(0)} tr`;
  return `${sign}${Math.round(abs).toLocaleString("vi-VN")}`;
};

const fmtPct = (v: number | null | undefined, signed = false) => {
  if (v === null || v === undefined || Number.isNaN(v)) return "NA";
  const pct = (v * 100).toFixed(2);
  return signed && v > 0 ? `+${pct}%` : `${pct}%`;
};

function getQuarter(monthStr: string): string {
  const m = Number((monthStr || "").split("-")[1] || 0);
  if (m >= 1 && m <= 3) return "Q1";
  if (m >= 4 && m <= 6) return "Q2";
  if (m >= 7 && m <= 9) return "Q3";
  if (m >= 10 && m <= 12) return "Q4";
  return "Khác";
}

/** Reusable Chart.js Canvas Wrapper with automatic lifecycle cleanup */
function InteractiveChartCanvas({
  config,
  height = 300,
}: {
  config: any;
  height?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }
    chartRef.current = new Chart(canvasRef.current, config);
    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [config]);

  return (
    <div style={{ height }} className="relative w-full">
      <canvas ref={canvasRef} />
    </div>
  );
}

interface ExecutiveBiDashboardProps {
  data: any;
}

type SortKey =
  | "month"
  | "store_id"
  | "region"
  | "completed_transactions"
  | "revenue"
  | "gross_profit"
  | "gross_margin"
  | "target_achievement_rate";

export default function ExecutiveBiDashboard({ data }: ExecutiveBiDashboardProps) {
  const kpis = data?.kpi?.kpis || {};
  const q34 = data?.kpi?.q3_vs_q4 || {};
  const decompositions = data?.kpi?.decompositions || {};
  const warrantyByCat = data?.kpi?.warranty_contact_by_category || [];
  const quarantineReasons = data?.reconcile?.quarantine_reasons || {};
  const monthlyRows: any[] = Array.isArray(data?.monthly_unit_rows) ? data.monthly_unit_rows : [];

  // Interactive Slicers
  const [quarterFilter, setQuarterFilter] = useState<string>("ALL");
  const [regionFilter, setRegionFilter] = useState<string>("ALL");
  const [dimension, setDimension] = useState<"channel" | "category" | "region" | "segment">("channel");
  const [rightChartTab, setRightChartTab] = useState<"warranty" | "quarantine">("warranty");

  // Detail Table Search & Sort
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortKey, setSortKey] = useState<SortKey>("revenue");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [pageSize, setPageSize] = useState<number>(10);

  const availableRegions = useMemo(() => {
    const set = new Set<string>();
    monthlyRows.forEach((r) => {
      if (r.region) set.add(String(r.region));
    });
    return Array.from(set).sort();
  }, [monthlyRows]);

  const availableQuarters = useMemo(() => {
    const set = new Set<string>();
    monthlyRows.forEach((r) => {
      const q = getQuarter(String(r.month || ""));
      if (q !== "Khác") set.add(q);
    });
    return Array.from(set).sort();
  }, [monthlyRows]);

  // Filtered monthly rows (by Time & Region Slicers)
  const filteredMonthlyRows = useMemo(() => {
    return monthlyRows.filter((r) => {
      if (regionFilter !== "ALL" && String(r.region) !== regionFilter) return false;
      if (quarterFilter === "Q3_Q4") {
        const q = getQuarter(String(r.month || ""));
        if (q !== "Q3" && q !== "Q4") return false;
      } else if (quarterFilter !== "ALL") {
        if (getQuarter(String(r.month || "")) !== quarterFilter) return false;
      }
      return true;
    });
  }, [monthlyRows, quarterFilter, regionFilter]);

  const isFiltered = quarterFilter !== "ALL" || regionFilter !== "ALL";

  // Aggregated monthly trend from filteredMonthlyRows
  const monthlyAgg = useMemo(() => {
    const map = new Map<
      string,
      { month: string; revenue: number; gross_profit: number; revenue_target: number; completed: number }
    >();
    filteredMonthlyRows.forEach((r) => {
      const m = String(r.month || "");
      if (!m) return;
      const cur = map.get(m) || { month: m, revenue: 0, gross_profit: 0, revenue_target: 0, completed: 0 };
      cur.revenue += Number(r.revenue || 0);
      cur.gross_profit += Number(r.gross_profit || 0);
      cur.revenue_target += Number(r.revenue_target || 0);
      cur.completed += Number(r.completed_transactions || 0);
      map.set(m, cur);
    });
    return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month));
  }, [filteredMonthlyRows]);

  // Dynamic filtered totals for banner / KPIs when sliced
  const filteredTotals = useMemo(() => {
    if (!isFiltered || filteredMonthlyRows.length === 0) return null;
    const rev = filteredMonthlyRows.reduce((s, r) => s + Number(r.revenue || 0), 0);
    const gp = filteredMonthlyRows.reduce((s, r) => s + Number(r.gross_profit || 0), 0);
    const target = filteredMonthlyRows.reduce((s, r) => s + Number(r.revenue_target || 0), 0);
    const comp = filteredMonthlyRows.reduce((s, r) => s + Number(r.completed_transactions || 0), 0);
    const sup = filteredMonthlyRows.reduce((s, r) => s + Number(r.completed_with_support || 0), 0);
    return {
      revenue: rev,
      gross_profit: gp,
      gross_margin: rev > 0 ? gp / rev : null,
      aov: comp > 0 ? rev / comp : null,
      target_rate: target > 0 ? rev / target : null,
      warranty_rate: comp > 0 ? sup / comp : null,
      completed: comp,
    };
  }, [isFiltered, filteredMonthlyRows]);

  // 1. TOP KPI CARDS CONFIG (with QoQ Q4 vs Q3 Delta Badges)
  const kpiCards = useMemo(() => {
    const revVal = filteredTotals ? filteredTotals.revenue : kpis.total_revenue?.value;
    const gpVal = filteredTotals ? filteredTotals.gross_profit : kpis.total_gross_profit?.value;
    const gmVal = filteredTotals ? filteredTotals.gross_margin : kpis.gross_margin?.value;
    const aovVal = filteredTotals ? filteredTotals.aov : kpis.avg_completed_tx_value?.value;
    const tgtVal = filteredTotals ? filteredTotals.target_rate : kpis.target_achievement_rate?.value;
    const warVal = filteredTotals ? filteredTotals.warranty_rate : kpis.warranty_contact_rate?.value;

    return [
      {
        label: "Tổng doanh thu ghi nhận",
        value: fmtVND(revVal),
        delta: q34?.revenue?.pct_change,
        deltaLabel: q34?.revenue?.pct_change !== undefined && q34?.revenue?.pct_change !== null
          ? `${fmtPct(q34.revenue.pct_change, true)} vs Q3`
          : null,
        positiveGood: true,
        sub: isFiltered ? "Theo bộ lọc đang chọn" : "SUM(r) trên COMPLETED",
        border: "border-t-blue-600",
        text: "text-blue-950",
      },
      {
        label: "Tổng lợi nhuận gộp",
        value: fmtVND(gpVal),
        delta: q34?.gross_profit?.pct_change,
        deltaLabel: q34?.gross_profit?.pct_change !== undefined && q34?.gross_profit?.pct_change !== null
          ? `${fmtPct(q34.gross_profit.pct_change, true)} vs Q3`
          : null,
        positiveGood: true,
        sub: isFiltered ? "Theo bộ lọc đang chọn" : "SUM(g) = SUM(r - c)",
        border: "border-t-emerald-600",
        text: "text-emerald-950",
      },
      {
        label: "Biên lợi nhuận gộp",
        value: fmtPct(gmVal),
        delta: q34?.gross_margin?.abs_change ?? (
          q34?.gross_margin?.q4 != null && q34?.gross_margin?.q3 != null
            ? q34.gross_margin.q4 - q34.gross_margin.q3
            : null
        ),
        deltaLabel:
          q34?.gross_margin?.q4 != null && q34?.gross_margin?.q3 != null
            ? `${((q34.gross_margin.q4 - q34.gross_margin.q3) * 100).toFixed(2)} đpt vs Q3`
            : null,
        positiveGood: true,
        sub: "SUM(g) / SUM(r)",
        border: "border-t-indigo-600",
        text: "text-indigo-950",
      },
      {
        label: "Giá trị đơn TB (AOV)",
        value: fmtVND(aovVal),
        delta: q34?.aov?.pct_change,
        deltaLabel: q34?.aov?.pct_change !== undefined && q34?.aov?.pct_change !== null
          ? `${fmtPct(q34.aov.pct_change, true)} vs Q3`
          : null,
        positiveGood: true,
        sub: "SUM(r) / COUNT(COMPLETED)",
        border: "border-t-violet-600",
        text: "text-violet-950",
      },
      {
        label: "Tỷ lệ đạt chỉ tiêu",
        value: fmtPct(tgtVal),
        delta: q34?.target_achievement?.abs_change,
        deltaLabel: q34?.target_achievement?.abs_change !== undefined && q34?.target_achievement?.abs_change !== null
          ? `${(q34.target_achievement.abs_change * 100).toFixed(2)} đpt vs Q3`
          : null,
        positiveGood: true,
        sub: "SUM(r) / SUM(target)",
        border: "border-t-amber-500",
        text: "text-amber-950",
      },
      {
        label: "Tỷ lệ liên hệ bảo hành",
        value: fmtPct(warVal),
        delta: q34?.warranty_contact_rate?.abs_change,
        deltaLabel: q34?.warranty_contact_rate?.abs_change !== undefined && q34?.warranty_contact_rate?.abs_change !== null
          ? `${(q34.warranty_contact_rate.abs_change * 100).toFixed(2)} đpt vs Q3`
          : null,
        positiveGood: false,
        sub: "KPI riêng (SUPPORT / COMPLETED)",
        border: "border-t-rose-500",
        text: "text-rose-950",
      },
    ];
  }, [kpis, q34, filteredTotals, isFiltered]);

  // 2. CHART 1: Monthly Trend Combo Chart (Revenue & GP Bars + Margin % Line)
  const monthlyChartConfig = useMemo(() => {
    const labels = monthlyAgg.map((m) => m.month);
    const revData = monthlyAgg.map((m) => m.revenue);
    const gpData = monthlyAgg.map((m) => m.gross_profit);
    const gmData = monthlyAgg.map((m) => (m.revenue > 0 ? (m.gross_profit / m.revenue) * 100 : 0));
    const totalRev = revData.reduce((a, b) => a + b, 0) || 1;

    return {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            type: "bar",
            label: "Doanh thu (VNĐ)",
            data: revData,
            backgroundColor: "rgba(37, 99, 235, 0.78)",
            hoverBackgroundColor: "rgba(29, 78, 216, 0.98)",
            borderRadius: 6,
            yAxisID: "y",
            order: 2,
          },
          {
            type: "bar",
            label: "Lợi nhuận gộp (VNĐ)",
            data: gpData,
            backgroundColor: "rgba(16, 185, 129, 0.82)",
            hoverBackgroundColor: "rgba(5, 150, 105, 1)",
            borderRadius: 6,
            yAxisID: "y",
            order: 3,
          },
          {
            type: "line",
            label: "Biên LN gộp (%)",
            data: gmData,
            borderColor: "#f59e0b",
            backgroundColor: "rgba(245, 158, 11, 0.14)",
            borderWidth: 3,
            pointRadius: 4,
            pointHoverRadius: 7,
            pointBackgroundColor: "#ffffff",
            pointBorderColor: "#f59e0b",
            pointBorderWidth: 2.5,
            tension: 0.3,
            yAxisID: "y1",
            order: 1,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: {
            position: "top",
            labels: { usePointStyle: true, boxWidth: 8, font: { size: 11, weight: "600" }, color: "#334155" },
          },
          tooltip: {
            backgroundColor: "rgba(15, 23, 42, 0.95)",
            titleColor: "#f8fafc",
            bodyColor: "#e2e8f0",
            borderColor: "#334155",
            borderWidth: 1,
            padding: 12,
            cornerRadius: 10,
            callbacks: {
              title: (items: any[]) => `Tháng ${items[0]?.label || ""}`,
              label: (ctx: any) => {
                const idx = ctx.dataIndex;
                if (ctx.datasetIndex === 0) {
                  const pct = ((ctx.parsed.y / totalRev) * 100).toFixed(2);
                  return ` Doanh thu: ${fmtVND(ctx.parsed.y)} (${pct}% tổng kỳ)`;
                }
                if (ctx.datasetIndex === 1) {
                  const margin = revData[idx] > 0 ? ((ctx.parsed.y / revData[idx]) * 100).toFixed(2) : "0.00";
                  return ` Lợi nhuận gộp: ${fmtVND(ctx.parsed.y)} (Biên ${margin}%)`;
                }
                return ` Biên LN gộp: ${Number(ctx.parsed.y).toFixed(2)}%`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: "#475569", font: { size: 11 }, maxRotation: 0, autoSkip: true },
          },
          y: {
            position: "left",
            grid: { color: "#f1f5f9" },
            ticks: {
              color: "#475569",
              font: { size: 11 },
              callback: (v: any) => fmtShortVND(Number(v)),
            },
          },
          y1: {
            position: "right",
            grid: { drawOnChartArea: false },
            ticks: {
              color: "#b45309",
              font: { size: 11 },
              callback: (v: any) => `${Number(v).toFixed(0)}%`,
            },
          },
        },
      },
    };
  }, [monthlyAgg]);

  // Active decomposition groups for Charts 2 & 3
  const activeDimGroups: any[] = useMemo(() => {
    const dObj = decompositions[dimension] || decompositions.channel || decompositions.category;
    return Array.isArray(dObj?.groups) ? dObj.groups : [];
  }, [decompositions, dimension]);

  const dimKey = useMemo(() => {
    if (decompositions[dimension]) return dimension;
    if (decompositions.channel) return "channel";
    return "category";
  }, [decompositions, dimension]);

  // 3. CHART 2: Q3 vs Q4 Gross Profit Decomposition (Grouped Bar)
  const decompBarConfig = useMemo(() => {
    const labels = activeDimGroups.map((g) => String(g[dimKey] ?? "Khác"));
    const q3Data = activeDimGroups.map((g) => Number(g.q3_gp ?? 0));
    const q4Data = activeDimGroups.map((g) => Number(g.q4_gp ?? 0));

    return {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "LN gộp Q3/2025",
            data: q3Data,
            backgroundColor: "rgba(99, 102, 241, 0.8)",
            hoverBackgroundColor: "rgba(79, 70, 229, 1)",
            borderRadius: 6,
          },
          {
            label: "LN gộp Q4/2025",
            data: q4Data,
            backgroundColor: q4Data.map((v) => (v < 0 ? "rgba(239, 68, 68, 0.85)" : "rgba(16, 185, 129, 0.82)")),
            hoverBackgroundColor: q4Data.map((v) => (v < 0 ? "rgba(220, 38, 38, 1)" : "rgba(5, 150, 105, 1)")),
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: {
            position: "top",
            labels: { usePointStyle: true, boxWidth: 8, font: { size: 11, weight: "600" }, color: "#334155" },
          },
          tooltip: {
            backgroundColor: "rgba(15, 23, 42, 0.95)",
            padding: 12,
            cornerRadius: 10,
            callbacks: {
              title: (items: any[]) => `Danh mục: ${items[0]?.label || ""}`,
              label: (ctx: any) => {
                const g = activeDimGroups[ctx.dataIndex];
                if (ctx.datasetIndex === 0) {
                  return ` Q3/2025: ${fmtVND(ctx.parsed.y)} (Biên ${fmtPct(g?.q3_gm)})`;
                }
                return ` Q4/2025: ${fmtVND(ctx.parsed.y)} (Biên ${fmtPct(g?.q4_gm)})`;
              },
              afterBody: (items: any[]) => {
                const g = activeDimGroups[items[0]?.dataIndex];
                if (!g) return [];
                return [
                  ` ───────────────────────`,
                  ` Δ LN gộp: ${fmtVND(g.gp_delta)}`,
                  ` Tỷ trọng biến động: ${fmtPct(g.share_of_gp_delta)}`,
                ];
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: "#475569", font: { size: 11 }, maxRotation: 0 },
          },
          y: {
            grid: { color: "#f1f5f9" },
            ticks: {
              color: "#475569",
              font: { size: 11 },
              callback: (v: any) => fmtShortVND(Number(v)),
            },
          },
        },
      },
    };
  }, [activeDimGroups, dimKey]);

  // 4. CHART 3: Revenue Share Doughnut (Q4 Revenue by selected Dimension)
  const shareDoughnutConfig = useMemo(() => {
    const labels = activeDimGroups.map((g) => String(g[dimKey] ?? "Khác"));
    const vals = activeDimGroups.map((g) => Math.max(0, Number(g.q4_rev ?? g.q3_rev ?? 0)));
    const total = vals.reduce((a, b) => a + b, 0) || 1;

    return {
      type: "doughnut",
      data: {
        labels,
        datasets: [
          {
            data: vals,
            backgroundColor: labels.map((_, i) => PALETTE[i % PALETTE.length]),
            hoverOffset: 12,
            borderWidth: 2,
            borderColor: "#ffffff",
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "62%",
        plugins: {
          legend: {
            position: "right",
            labels: {
              usePointStyle: true,
              padding: 12,
              font: { size: 11, weight: "600" },
              color: "#334155",
              generateLabels: (chart: any) => {
                const ds = chart.data.datasets[0];
                return (chart.data.labels || []).map((lbl: string, i: number) => {
                  const v = Number(ds.data[i] || 0);
                  const pct = ((v / total) * 100).toFixed(1);
                  return {
                    text: `${lbl} (${pct}%)`,
                    fillStyle: ds.backgroundColor[i],
                    strokeStyle: "#ffffff",
                    lineWidth: 1,
                    index: i,
                  };
                });
              },
            },
          },
          tooltip: {
            backgroundColor: "rgba(15, 23, 42, 0.95)",
            padding: 12,
            cornerRadius: 10,
            callbacks: {
              label: (ctx: any) => {
                const v = Number(ctx.parsed || 0);
                const pct = ((v / total) * 100).toFixed(2);
                const g = activeDimGroups[ctx.dataIndex];
                return [
                  ` ${ctx.label}: ${fmtVND(v)}`,
                  ` Tỷ trọng doanh thu: ${pct}%`,
                  g?.q4_gm !== undefined ? ` Biên LN gộp Q4: ${fmtPct(g.q4_gm)}` : "",
                ].filter(Boolean);
              },
            },
          },
        },
      },
    };
  }, [activeDimGroups, dimKey]);

  // 5. CHART 4: Warranty Contact Rate by Category OR Quarantine Reasons
  const rightChartConfig = useMemo(() => {
    const showWarranty = rightChartTab === "warranty" && warrantyByCat.length > 0;
    if (showWarranty) {
      const labels = warrantyByCat.map((w: any) => String(w.category));
      const rates = warrantyByCat.map((w: any) => Number((w.warranty_contact_rate || 0) * 100));
      return {
        type: "bar",
        data: {
          labels,
          datasets: [
            {
              label: "Tỷ lệ liên hệ bảo hành (%)",
              data: rates,
              backgroundColor: labels.map((_: any, i: number) => PALETTE[(i + 2) % PALETTE.length]),
              hoverBackgroundColor: "#1d4ed8",
              borderRadius: 6,
            },
          ],
        },
        options: {
          indexAxis: "y",
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: "rgba(15, 23, 42, 0.95)",
              padding: 12,
              cornerRadius: 10,
              callbacks: {
                label: (ctx: any) => {
                  const w = warrantyByCat[ctx.dataIndex];
                  return [
                    ` Nhóm: ${w.category}`,
                    ` Tỷ lệ bảo hành: ${Number(ctx.parsed.x).toFixed(2)}%`,
                    ` Số đơn có liên hệ: ${(w.completed_with_support ?? w.support_tx ?? 0).toLocaleString("vi-VN")} / ${(w.completed_transactions ?? w.completed_tx ?? 0).toLocaleString("vi-VN")} đơn`,
                  ];
                },
              },
            },
          },
          scales: {
            x: {
              max: 100,
              grid: { color: "#f1f5f9" },
              ticks: { color: "#475569", font: { size: 11 }, callback: (v: any) => `${v}%` },
            },
            y: {
              grid: { display: false },
              ticks: { color: "#334155", font: { size: 11, weight: "600" } },
            },
          },
        },
      };
    }

    const entries = Object.entries(quarantineReasons).sort((a: any, b: any) => Number(b[1]) - Number(a[1]));
    const totalQ = entries.reduce((s, [, v]) => s + Number(v), 0) || 1;
    return {
      type: "bar",
      data: {
        labels: entries.map(([k]) => k),
        datasets: [
          {
            label: "Số dòng cách ly",
            data: entries.map(([, v]) => Number(v)),
            backgroundColor: "rgba(245, 158, 11, 0.85)",
            hoverBackgroundColor: "rgba(217, 119, 6, 1)",
            borderRadius: 6,
          },
        ],
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: "rgba(15, 23, 42, 0.95)",
            padding: 12,
            cornerRadius: 10,
            callbacks: {
              label: (ctx: any) => {
                const v = Number(ctx.parsed.x || 0);
                const pct = ((v / totalQ) * 100).toFixed(2);
                return ` ${ctx.label}: ${v.toLocaleString("vi-VN")} dòng (${pct}%)`;
              },
            },
          },
        },
        scales: {
          x: { grid: { color: "#f1f5f9" }, ticks: { color: "#475569", font: { size: 11 } } },
          y: { grid: { display: false }, ticks: { color: "#334155", font: { size: 11 } } },
        },
      },
    };
  }, [rightChartTab, warrantyByCat, quarantineReasons]);

  // 6. BOTTOM DETAIL TABLE (Searchable + Sortable)
  const sortedTableRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = filteredMonthlyRows.filter((r) => {
      if (!q) return true;
      return (
        String(r.month || "").toLowerCase().includes(q) ||
        String(r.store_id || "").toLowerCase().includes(q) ||
        String(r.unit_name || "").toLowerCase().includes(q) ||
        String(r.region || "").toLowerCase().includes(q)
      );
    });
    return [...matched].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === "number" && typeof bv === "number") {
        return sortDir === "asc" ? av - bv : bv - av;
      }
      return sortDir === "asc"
        ? String(av || "").localeCompare(String(bv || ""))
        : String(bv || "").localeCompare(String(av || ""));
    });
  }, [filteredMonthlyRows, searchQuery, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  return (
    <div className="space-y-6">
      {/* TIER 1: EXECUTIVE KPI CARDS STRIP */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <BarChart3 className="h-5 w-5 text-blue-600" /> Executive BI Dashboard — Tổng quan Hiệu suất Kinh doanh
            </h2>
            <p className="text-xs text-slate-500">
              Dữ liệu thực tế sau đối soát 100% • Di chuột vào biểu đồ để xem tooltip chi tiết (giá trị tuyệt đối &amp; tỷ lệ %)
            </p>
          </div>
          {isFiltered && (
            <button
              type="button"
              onClick={() => {
                setQuarterFilter("ALL");
                setRegionFilter("ALL");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Đặt lại bộ lọc
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {kpiCards.map((card) => {
            const hasDelta = card.delta !== null && card.delta !== undefined && !Number.isNaN(card.delta);
            const isUp = hasDelta && Number(card.delta) >= 0;
            const isGood = hasDelta ? (card.positiveGood ? isUp : !isUp) : true;
            return (
              <div
                key={card.label}
                className={`rounded-2xl border border-slate-200/90 border-t-4 ${card.border} bg-white p-5 shadow-sm transition hover:shadow-md`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {card.label}
                  </span>
                  {hasDelta && card.deltaLabel && (
                    <span
                      className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        isGood ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {isUp ? (
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      ) : (
                        <ArrowDownRight className="h-3.5 w-3.5" />
                      )}
                      {card.deltaLabel}
                    </span>
                  )}
                </div>
                <div className={`mt-2.5 text-2xl font-extrabold tracking-tight ${card.text}`}>
                  {card.value}
                </div>
                <div className="mt-1.5 text-[11px] text-slate-500">{card.sub}</div>
              </div>
            );
          })}
        </div>
      </section>

      {/* INTERACTIVE FILTER / SLICER BAR */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <Filter className="h-3.5 w-3.5 text-blue-600" /> Bộ lọc thời gian:
            </span>
            {[
              { id: "ALL", label: "Cả năm" },
              ...availableQuarters.map((q) => ({ id: q, label: q })),
              ...(availableQuarters.includes("Q3") && availableQuarters.includes("Q4")
                ? [{ id: "Q3_Q4", label: "Q3 & Q4" }]
                : []),
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setQuarterFilter(item.id)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  quarterFilter === item.id
                    ? "bg-blue-600 text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {availableRegions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-700">Khu vực:</span>
              {["ALL", ...availableRegions].map((reg) => (
                <button
                  key={reg}
                  type="button"
                  onClick={() => setRegionFilter(reg)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    regionFilter === reg
                      ? "bg-emerald-600 text-white shadow-sm"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {reg === "ALL" ? "Tất cả" : reg}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-700">
              <SlidersHorizontal className="h-3.5 w-3.5 text-indigo-600" /> Chiều phân rã:
            </span>
            {[
              { id: "channel", label: "Kênh bán" },
              { id: "category", label: "Nhóm hàng" },
              ...(decompositions.region ? [{ id: "region", label: "Khu vực" }] : []),
              ...(decompositions.segment ? [{ id: "segment", label: "Phân khúc" }] : []),
            ].map((dim) => (
              <button
                key={dim.id}
                type="button"
                onClick={() => setDimension(dim.id as any)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  dimension === dim.id
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {dim.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* TIER 2: 2x2 INTERACTIVE CHARTS GRID */}
      <section className="grid gap-5 lg:grid-cols-2">
        {/* Chart 1: Monthly Trend Combo */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Xu hướng Doanh thu, Lợi nhuận gộp &amp; Biên LN gộp theo Tháng
              </h3>
              <p className="text-[11px] text-slate-500">
                Biểu đồ kết hợp (Cột: VNĐ | Đường: Biên %) — Cập nhật theo bộ lọc Thời gian &amp; Khu vực
              </p>
            </div>
            <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
              {monthlyAgg.length} tháng
            </span>
          </div>
          {monthlyAgg.length > 0 ? (
            <InteractiveChartCanvas config={monthlyChartConfig} height={310} />
          ) : (
            <div className="flex h-[310px] items-center justify-center text-xs text-slate-400">
              Không có dữ liệu tháng cho bộ lọc hiện tại.
            </div>
          )}
        </div>

        {/* Chart 2: Q3 vs Q4 Gross Profit Decomposition */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                So sánh Lợi nhuận gộp Q3 vs Q4/2025 theo{" "}
                {dimKey === "channel"
                  ? "Kênh bán"
                  : dimKey === "category"
                  ? "Nhóm sản phẩm"
                  : dimKey === "region"
                  ? "Khu vực"
                  : "Phân khúc"}
              </h3>
              <p className="text-[11px] text-slate-500">
                Di chuột vào cột để xem Δ LN gộp, biên Q3/Q4 và tỷ trọng đóng góp biến động (%)
              </p>
            </div>
            {q34?.gross_profit?.abs_change !== undefined && (
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                  q34.gross_profit.abs_change >= 0
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-rose-50 text-rose-700"
                }`}
              >
                {q34.gross_profit.abs_change >= 0 ? (
                  <TrendingUp className="h-3 w-3" />
                ) : (
                  <TrendingDown className="h-3 w-3" />
                )}
                {fmtShortVND(q34.gross_profit.abs_change)}
              </span>
            )}
          </div>
          {activeDimGroups.length > 0 ? (
            <InteractiveChartCanvas config={decompBarConfig} height={310} />
          ) : (
            <div className="flex h-[310px] items-center justify-center text-xs text-slate-400">
              Chưa có dữ liệu phân rã Q3 vs Q4.
            </div>
          )}
        </div>

        {/* Chart 3: Revenue Share Doughnut */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-slate-900">
              Cơ cấu Doanh thu Q4/2025 theo{" "}
              {dimKey === "channel"
                ? "Kênh bán"
                : dimKey === "category"
                ? "Nhóm sản phẩm"
                : dimKey === "region"
                ? "Khu vực"
                : "Phân khúc"}
            </h3>
            <p className="text-[11px] text-slate-500">
              Di chuột vào từng lát cắt để làm nổi bật và xem doanh thu tuyệt đối + tỷ lệ (%)
            </p>
          </div>
          {activeDimGroups.length > 0 ? (
            <InteractiveChartCanvas config={shareDoughnutConfig} height={290} />
          ) : (
            <div className="flex h-[290px] items-center justify-center text-xs text-slate-400">
              Chưa có dữ liệu cơ cấu doanh thu.
            </div>
          )}
        </div>

        {/* Chart 4: Warranty Contact Rate / Quarantine Reasons */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {rightChartTab === "warranty" && warrantyByCat.length > 0
                  ? "Tỷ lệ Liên hệ Bảo hành theo Nhóm sản phẩm"
                  : "Phân bố Lý do Cách ly Dữ liệu (Quarantine)"}
              </h3>
              <p className="text-[11px] text-slate-500">
                {rightChartTab === "warranty" && warrantyByCat.length > 0
                  ? "Lưu ý: Liên hệ bảo hành phản ánh nhu cầu hỗ trợ, không đồng nghĩa lỗi sản phẩm"
                  : "Chi tiết số dòng và tỷ lệ % từng nhóm lỗi đã cách ly tại Chốt 1"}
              </p>
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold">
              {warrantyByCat.length > 0 && (
                <button
                  type="button"
                  onClick={() => setRightChartTab("warranty")}
                  className={`rounded-md px-2.5 py-1 transition ${
                    rightChartTab === "warranty" ? "bg-white text-blue-700 shadow-sm" : "text-slate-600"
                  }`}
                >
                  Bảo hành
                </button>
              )}
              <button
                type="button"
                onClick={() => setRightChartTab("quarantine")}
                className={`rounded-md px-2.5 py-1 transition ${
                  rightChartTab === "quarantine" || warrantyByCat.length === 0
                    ? "bg-white text-amber-700 shadow-sm"
                    : "text-slate-600"
                }`}
              >
                Lý do cách ly
              </button>
            </div>
          </div>
          <InteractiveChartCanvas config={rightChartConfig} height={290} />
        </div>
      </section>

      {/* TIER 3: SEARCHABLE & SORTABLE DETAIL DATA TABLE */}
      {monthlyRows.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Bảng Dữ liệu Chi tiết theo Tháng &amp; Cửa hàng (`monthly_unit_kpi`)
              </h3>
              <p className="text-xs text-slate-500">
                Hiển thị <b>{Math.min(pageSize, sortedTableRows.length)}</b> /{" "}
                <b>{sortedTableRows.length.toLocaleString("vi-VN")}</b> dòng khớp bộ lọc — Bấm tiêu đề cột để sắp xếp
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm tháng, mã CH, khu vực..."
                  className="w-56 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </div>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
              >
                <option value={10}>10 dòng</option>
                <option value={25}>25 dòng</option>
                <option value={100}>100 dòng</option>
                <option value={9999}>Tất cả</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  {[
                    { key: "month", label: "Tháng", align: "text-left" },
                    { key: "store_id", label: "Cửa hàng", align: "text-left" },
                    { key: "region", label: "Khu vực", align: "text-left" },
                    { key: "completed_transactions", label: "Đơn hoàn tất", align: "text-right" },
                    { key: "revenue", label: "Doanh thu (VNĐ)", align: "text-right" },
                    { key: "gross_profit", label: "Lợi nhuận gộp (VNĐ)", align: "text-right" },
                    { key: "gross_margin", label: "Biên LN gộp", align: "text-right" },
                    { key: "target_achievement_rate", label: "Đạt chỉ tiêu", align: "text-right" },
                  ].map((col) => (
                    <th
                      key={col.key}
                      onClick={() => toggleSort(col.key as SortKey)}
                      className={`cursor-pointer select-none px-3 py-2.5 font-semibold hover:bg-slate-100 ${col.align}`}
                    >
                      <span className="inline-flex items-center gap-1">
                        {col.label}
                        <ArrowUpDown
                          className={`h-3 w-3 ${
                            sortKey === col.key ? "text-blue-600" : "text-slate-400"
                          }`}
                        />
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedTableRows.slice(0, pageSize).map((r, idx) => {
                  const gm = Number(r.gross_margin || 0);
                  const tgt = Number(r.target_achievement_rate || 0);
                  return (
                    <tr key={`${r.month}-${r.store_id}-${idx}`} className="hover:bg-blue-50/40 transition">
                      <td className="px-3 py-2 font-mono font-medium text-slate-700">{r.month}</td>
                      <td className="px-3 py-2">
                        <span className="font-mono font-semibold text-slate-900">{r.store_id}</span>
                        {r.unit_name && (
                          <span className="ml-1.5 text-slate-500">({r.unit_name})</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          {r.region || "—"}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-slate-700">
                        {Number(r.completed_transactions || 0).toLocaleString("vi-VN")}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-medium text-slate-900">
                        {Math.round(Number(r.revenue || 0)).toLocaleString("vi-VN")}
                      </td>
                      <td
                        className={`px-3 py-2 text-right font-mono font-semibold ${
                          Number(r.gross_profit || 0) < 0 ? "text-rose-600" : "text-emerald-700"
                        }`}
                      >
                        {Math.round(Number(r.gross_profit || 0)).toLocaleString("vi-VN")}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            gm < 0.05
                              ? "bg-rose-50 text-rose-700"
                              : gm < 0.15
                              ? "bg-amber-50 text-amber-700"
                              : "bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          {fmtPct(gm)}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            tgt >= 1
                              ? "bg-emerald-50 text-emerald-700"
                              : tgt >= 0.9
                              ? "bg-blue-50 text-blue-700"
                              : "bg-rose-50 text-rose-700"
                          }`}
                        >
                          {r.revenue_target ? fmtPct(tgt) : "NA"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
