export const INDEX_GUIDES = {
  NDVI: {
    name: "Normalized Difference Vegetation Index",
    meaning: "Shows how strongly the canopy reflects near-infrared light compared with red light. Greener vegetation often has higher NDVI.",
    bands: "Sentinel-2 B8 (near-infrared, 10 m) and B4 (red, 10 m).",
    reading: "A local drop can indicate sparse canopy, soil exposure, harvest, or stress. Compare with nearby plants and earlier passes.",
  },
  NDRE: {
    name: "Normalized Difference Red Edge",
    meaning: "Uses the red-edge response to help track canopy chlorophyll, including changes in dense vegetation.",
    bands: "Sentinel-2 B8 (near-infrared, 10 m) and B5 (red edge, 20 m). Bands are aligned to the analysis grid.",
    reading: "Lower values can accompany reduced chlorophyll or canopy cover. Nutrients, growth stage, and disease can all influence the signal.",
  },
  NDMI: {
    name: "Normalized Difference Moisture Index",
    meaning: "Compares near-infrared and shortwave infrared reflectance to estimate relative canopy moisture.",
    bands: "Sentinel-2 B8 (near-infrared, 10 m) and B11 (shortwave infrared, 20 m). Bands are aligned to the analysis grid.",
    reading: "Lower values can suggest drier vegetation. Check irrigation, soil conditions, and crop cover before drawing conclusions.",
  },
  NDWI: {
    name: "Normalized Difference Water Index",
    meaning: "The green–near-infrared version of NDWI helps distinguish open water and wet surfaces.",
    bands: "Sentinel-2 B3 (green, 10 m) and B8 (near-infrared, 10 m).",
    reading: "Higher values can indicate open water or wet ground. Vegetation and soil also affect the reading.",
  },
};

export const CANOPY_GUIDE = {
  name: "Canopy stress screening",
  meaning: "Canopy Variance summarizes unusual spectral responses within the field. It is a screening score, not a measurement of statistical variance or a disease diagnosis.",
  reading: "Yellow zone polygons are Watch areas with scores from 35% to below 60%. Red polygons contain at least one pixel scoring 60% or higher and are labeled Stressed. A patch can contain both levels.",
  steps: [
    "For each pass, compare each pixel’s NDVI, NDRE, and NDMI with the field mean. Divide the difference by the field standard deviation, with a minimum of 0.03.",
    "Convert negative standardized differences into deficits by dividing their magnitude by 2.5 and limiting each result to 0–1.",
    "Calculate a temporal drop from the previous usable pass: the negative sum of the NDVI and NDMI changes divided by 0.25, limited to 0–1. The first pass uses zero change.",
    "Combine 35% vigor deficit, 30% moisture deficit, 20% chlorophyll deficit, and 15% temporal drop. Multiply by 100 for the score.",
    "Group adjacent Watch and Stressed pixels into polygons. The headline score is the 95th percentile of field pixel scores. The area percentage counts pixels scoring at least 50%.",
  ],
  caution: "Heatmap colors show relative index values on the legend, and yellow heatmap pixels do not automatically mean stress. Inspect flagged areas on the ground.",
};
