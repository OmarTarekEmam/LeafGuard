import unittest

import pandas as pd
from rasterio.transform import from_origin
from rasterio.warp import transform_geom
from shapely.geometry import Polygon, mapping, shape

from services.pipeline import _build_stress_zones


class StressZoneBoundaryTests(unittest.TestCase):
    def test_pixel_zone_is_clipped_to_field_boundary_and_area_updated(self):
        utm_epsg = 32631
        field_boundary_utm = Polygon([
            (500000, 1000000),
            (500004, 1000000),
            (500004, 1000010),
            (500000, 1000010),
            (500000, 1000000),
        ])
        field_geometry = transform_geom(
            f"EPSG:{utm_epsg}",
            "EPSG:4326",
            mapping(field_boundary_utm),
        )
        scored_pixels = pd.DataFrame({
            "ralstonia_pct": [70.0],
            "zone": ["stressed"],
            "row": [0],
            "col": [0],
            "primary_driver": ["Canopy Vigor (NDVI)"],
        })

        _, _, _, features = _build_stress_zones(
            scored_sub=scored_pixels,
            grid_shape=(1, 1),
            transform=from_origin(500000, 1000010, 10, 10),
            utm_epsg=utm_epsg,
            field_geometry=field_geometry,
        )

        self.assertEqual(len(features), 1)
        clipped_zone_utm = shape(transform_geom(
            "EPSG:4326",
            f"EPSG:{utm_epsg}",
            features[0]["geometry"],
        ))
        self.assertLess(clipped_zone_utm.difference(field_boundary_utm).area, 1e-6)
        self.assertAlmostEqual(clipped_zone_utm.area, 40.0, places=2)
        self.assertEqual(features[0]["properties"]["area_m2"], 40)


if __name__ == "__main__":
    unittest.main()
