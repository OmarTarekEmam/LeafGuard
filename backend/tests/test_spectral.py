import unittest

import numpy as np

from services.spectral import compute_masks_and_indices


class SpectralIndexTests(unittest.TestCase):
    def test_indices_use_their_expected_sentinel2_bands(self):
        bands = {
            "B03": np.array([[[0.20]]]),
            "B04": np.array([[[0.10]]]),
            "B05": np.array([[[0.15]]]),
            "B08": np.array([[[0.50]]]),
            "B11": np.array([[[0.30]]]),
        }
        _, _, indices = compute_masks_and_indices(
            np.array([[[4]]]),
            bands,
            np.array([[True]]),
        )

        expected = {
            "NDVI": (0.50 - 0.10) / (0.50 + 0.10),
            "NDRE": (0.50 - 0.15) / (0.50 + 0.15),
            "NDMI": (0.50 - 0.30) / (0.50 + 0.30),
            "NDWI": (0.20 - 0.50) / (0.20 + 0.50),
        }
        for name, value in expected.items():
            self.assertAlmostEqual(float(indices[name][0, 0, 0]), value)


if __name__ == "__main__":
    unittest.main()
