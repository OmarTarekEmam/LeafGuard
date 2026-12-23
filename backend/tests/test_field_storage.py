import unittest

from pydantic import ValidationError

from api.fields import FieldInput


class FieldInputTests(unittest.TestCase):
    def test_valid_polygon_and_trimmed_name(self):
        field = FieldInput(
            name="  Test field  ", plantingDate="2026-01-01",
            geometry={"type": "Polygon", "coordinates": [
                [[30, 31], [30.001, 31], [30.001, 31.001], [30, 31]]
            ]},
        )
        self.assertEqual(field.name, "Test field")

    def test_rejects_invalid_polygon(self):
        for geometry in (
            {"type": "Point", "coordinates": [30, 31]},
            {"type": "Polygon", "coordinates": [
                [[181, 31], [182, 31], [182, 32], [181, 31]]
            ]},
            {"type": "Polygon", "coordinates": [
                [[30, 31], [31, 32], [30, 32], [31, 31], [30, 31]]
            ]},
        ):
            with self.subTest(geometry=geometry), self.assertRaises(ValidationError):
                FieldInput(name="Test", plantingDate="2026-01-01", geometry=geometry)


if __name__ == "__main__":
    unittest.main()
