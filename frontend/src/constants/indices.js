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
    desc: "Biomass density",
    swatches: CANOPY_SWATCHES,
  },
  {
    key: "NDRE",
    label: "Red-Edge Chlorophyll",
    desc: "Early leaf yellowing",
    swatches: CANOPY_SWATCHES,
  },
  {
    key: "NDMI",
    label: "Canopy Moisture",
    desc: "Vascular water stress",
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
    desc: "Irrigation / wet soil",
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