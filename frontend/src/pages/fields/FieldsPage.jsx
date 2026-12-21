import { Map, Plus, Trash2 } from "lucide-react";
import {
  confirmAction,
  showErrorAlert,
  showSuccessToast,
} from "../../utils/sweetAlert";

function FieldPreview({ geometry }) {
  const ring = geometry?.coordinates?.[0]?.slice(0, -1) ?? [];
  if (!ring.length) return <div className="field-card__map field-preview-empty" />;

  const longitudes = ring.map(([longitude]) => longitude);
  const latitudes = ring.map(([, latitude]) => latitude);
  const minLongitude = Math.min(...longitudes);
  const maxLongitude = Math.max(...longitudes);
  const minLatitude = Math.min(...latitudes);
  const maxLatitude = Math.max(...latitudes);
  const width = maxLongitude - minLongitude || 1;
  const height = maxLatitude - minLatitude || 1;
  const points = ring
    .map(([longitude, latitude]) => {
      const x = 14 + ((longitude - minLongitude) / width) * 212;
      const y = 116 - ((latitude - minLatitude) / height) * 92;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <div className="field-card__map field-preview">
      <svg viewBox="0 0 240 140" role="img" aria-label="Saved field boundary">
        <polygon points={points} />
      </svg>
    </div>
  );
}

export default function FieldsPage({ fields, storageError, onDeleteField, onOpenField, onAddField }) {
  const confirmDeleteField = async (field) => {
    const result = await confirmAction({
      title: "Delete this field?",
      text: `${field.name} will be removed from this browser.`,
      confirmButtonText: "Delete field",
      cancelButtonText: "Keep field",
    });

    if (!result.isConfirmed) return;
    if (!onDeleteField(field.id)) {
      await showErrorAlert("Field not deleted", "Check browser storage and try again.");
      return;
    }
    await showSuccessToast("Field deleted");
  };

  return (
    <section className="fields-page view-enter">
      <header className="page-head">
        <div>
          <h1 className="page-head__title">Field overview</h1>
          <p className="page-head__text">Choose a saved field to open its satellite dashboard.</p>
        </div>
        <span className="pill-count">
          {fields.length} {fields.length === 1 ? "field" : "fields"}
        </span>
      </header>

      {storageError && <p className="error-banner">{storageError}</p>}

      {fields.length === 0 ? (
        <section className="empty">
          <span className="empty__icon"><Map size={24} /></span>
          <h2 className="empty__title">Create your first field</h2>
          <p className="empty__text">
            Save a potato field boundary to run satellite analysis and monitor its indices.
          </p>
        </section>
      ) : (
        <section className="fields-grid" aria-label="Saved fields">
          {fields.map((field) => (
            <article
              className="field-card"
              key={field.id}
              onClick={() => onOpenField(field)}
            >
              <header className="field-card__head">
                <div>
                  <h2 className="field-card__title">{field.name} · {field.crop}</h2>
                  <p className="field-card__meta">
                    {Number(field.area).toFixed(2)} ha · Planted {field.plantingDate}
                  </p>
                </div>
                <button
                  type="button"
                  className="icon-btn field-card__delete"
                  title={`Delete ${field.name}`}
                  aria-label={`Delete ${field.name}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    confirmDeleteField(field);
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </header>
              <FieldPreview geometry={field.geometry} />
              <button
                type="button"
                className="btn btn--light btn--small field-card__button"
                onClick={(event) => {
                  event.stopPropagation();
                  onOpenField(field);
                }}
              >
                Open field
              </button>
            </article>
          ))}
        </section>
      )}

      <section className="create-bar">
        <div>
          <h2 className="create-bar__title">Create new field</h2>
          <p className="create-bar__text">Draw a boundary or enter its coordinates.</p>
        </div>
        <button type="button" className="btn btn--primary btn--small" onClick={onAddField}>
          <Plus size={16} /> Add field
        </button>
      </section>

    </section>
  );
}
