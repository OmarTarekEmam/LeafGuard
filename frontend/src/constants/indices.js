export const API_BASE = import.meta.env.VITE_API_BASE || "http://127.0.0.1:8000";

export const CANOPY_SWATCHES = [
  "#a50026",
  "#d73027",
  "#f46d43",
  "#fdae61",
  "#fee08b",
  "#d9ef8b",
  "#a6d96a",
  "#66bd63",
  "#1a9850",
  "#006837",
];

export const INDEX_CARDS = [
  {
    key: "NDVI",
    label: "Canopy Vigor",
    formula: "(NIR − Red) / (NIR + Red)",
    desc: "Average of cloud-free pixels. Higher means a greener, fuller canopy.",
    insight:
      "Each clear pixel is near-infrared minus red, divided by their sum (Sentinel-2 B8 and B4). Cloud, shadow, and snow are left out. The number is the average of the remaining pixels inside the field.",
    swatches: CANOPY_SWATCHES,
  },
  {
    key: "NDRE",
    label: "Red-Edge Chlorophyll",
    formula: "(NIR − Red edge) / (NIR + Red edge)",
    desc: "Average of cloud-free pixels. Tracks chlorophyll before the canopy thins.",
    insight:
      "Each clear pixel is near-infrared minus the red-edge band, divided by their sum (Sentinel-2 B8 and B5). Cloud, shadow, and snow are left out. The number is the average of the remaining pixels inside the field.",
    swatches: CANOPY_SWATCHES,
  },
  {
    key: "NDMI",
    label: "Canopy Moisture",
    formula: "(NIR − SWIR) / (NIR + SWIR)",
    desc: "Average of cloud-free pixels. Higher means more water in the canopy.",
    insight:
      "Each clear pixel is near-infrared minus shortwave infrared, divided by their sum (Sentinel-2 B8 and B11). Cloud, shadow, and snow are left out. The number is the average of the remaining pixels inside the field.",
    swatches: [
      "#8c2d04",
      "#cc4c02",
      "#ec7014",
      "#fe9929",
      "#fec44f",
      "#fee391",
      "#7fcdbb",
      "#41b6c4",
      "#1d91c0",
      "#0c2c84",
    ],
  },
  {
    key: "NDWI",
    label: "Surface Water",
    formula: "(Green − NIR) / (Green + NIR)",
    desc: "Average of cloud-free pixels. Higher means wetter ground or open water.",
    insight:
      "Each clear pixel is green minus near-infrared, divided by their sum (Sentinel-2 B3 and B8). Cloud, shadow, and snow are left out. The number is the average of the remaining pixels inside the field.",
    swatches: [
      "#993404",
      "#d95f0e",
      "#fe9929",
      "#fec44f",
      "#ffffbf",
      "#c7e9b4",
      "#7fcdbb",
      "#41b6c4",
      "#2c7fb8",
      "#253494",
    ],
  },
];