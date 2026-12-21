import { Radio } from "lucide-react";

export default function IotSensorPlacementBar({ sensorPins, onSelectPin }) {
  if (!sensorPins?.length) return null;

  return (
    <div className="iot-placement-bar">
      <div className="iot-bar-title">
        <Radio size={15} />
        <span>Recommended LeafGuard IoT Sensor Locations:</span>
      </div>
      <div className="iot-chip-list">
        {sensorPins.map((pin) => (
          <button
            key={pin.sensor_id}
            type="button"
            className={`iot-pin-chip severity-${pin.severity}`}
            onClick={() => onSelectPin(pin)}
            title="Click to zoom map to this IoT installation spot"
          >
            <strong>{pin.sensor_id}</strong>
            <span>
              {pin.infection_risk_pct}% risk · {pin.lat}, {pin.lng}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}