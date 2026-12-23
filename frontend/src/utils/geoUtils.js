export function isPointInPolygon(lat, lon, geometry) {
  const rings = geometry?.coordinates;
  if (geometry?.type !== "Polygon" || !rings?.length) return false;

  const isInsideRing = (ring) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
        inside = !inside;
      }
    }
    return inside;
  };

  return isInsideRing(rings[0]) && !rings.slice(1).some(isInsideRing);
}

export function computeAreaHectares(geojson) {
  const ring = geojson?.coordinates?.[0];
  if (!ring || ring.length < 4) return 0;
  const R = 6378137;
  let area = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [lon1, lat1] = ring[i];
    const [lon2, lat2] = ring[i + 1];
    area +=
      (((lon2 - lon1) * Math.PI) / 180) *
      (2 + Math.sin((lat1 * Math.PI) / 180) + Math.sin((lat2 * Math.PI) / 180));
  }
  return Math.abs((area * R * R) / 2) / 10000;
}

export function buildPolygonFromPoint(lat, lon) {
  const dLat = 0.0007;
  const dLon = 0.00075 / Math.max(Math.cos((lat * Math.PI) / 180), 0.2);
  return {
    type: "Polygon",
    coordinates: [
      [
        [lon - dLon, lat - dLat],
        [lon + dLon, lat - dLat],
        [lon + dLon, lat + dLat],
        [lon - dLon, lat + dLat],
        [lon - dLon, lat - dLat],
      ],
    ],
  };
}

export function parseCoordinateInput(raw) {
  const text = raw.trim();
  if (!text) return null;

  const hemiMatches = [...text.matchAll(/([+-]?\d+(?:\.\d+)?)\s*°?\s*([NSEW])/gi)];
  if (hemiMatches.length === 2) {
    let lat = null;
    let lon = null;
    for (const m of hemiMatches) {
      const val = parseFloat(m[1]);
      const dir = m[2].toUpperCase();
      if (!Number.isFinite(val)) return null;
      if (dir === "N" || dir === "S") {
        lat = dir === "S" ? -Math.abs(val) : Math.abs(val);
      } else {
        lon = dir === "W" ? -Math.abs(val) : Math.abs(val);
      }
    }
    if (lat !== null && lon !== null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      return buildPolygonFromPoint(lat, lon);
    }
  }

  const nums = text
    .split(/[\s,;•]+/)
    .filter(Boolean)
    .map((n) => Number(n));

  if (nums.length === 2 && nums.every(Number.isFinite)) {
    const [lat, lon] = nums;
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      return buildPolygonFromPoint(lat, lon);
    }
  }

  if (nums.length === 4 && nums.every(Number.isFinite)) {
    const [minLon, minLat, maxLon, maxLat] = nums;
    if (minLon < maxLon && minLat < maxLat) {
      return {
        type: "Polygon",
        coordinates: [
          [
            [minLon, minLat],
            [maxLon, minLat],
            [maxLon, maxLat],
            [minLon, maxLat],
            [minLon, minLat],
          ],
        ],
      };
    }
  }

  return null;
}
