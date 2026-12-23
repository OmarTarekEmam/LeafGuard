import { useState } from "react";
import { AlertTriangle, Map as MapIcon, Plus, Trash2, UserRound } from "lucide-react";
import { fieldFreshness } from "../../utils/fieldFreshness";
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

export default function FieldsPage({
  fields, storageError, onDeleteField, onOpenField, onAddField, isAdmin,
}) {
  const [creatorFilter, setCreatorFilter] = useState("all");
  const creators = [...new Map(fields.filter((field) => field.creator)
    .map((field) => [String(field.creator.id), field.creator])).values()]
    .sort((a, b) => a.name.localeCompare(b.name));
  const activeFilter = creatorFilter === "all" || (creatorFilter === "unknown" && fields.some((field) => !field.creator)) ||
    creators.some((creator) => String(creator.id) === creatorFilter) ? creatorFilter : "all";
  const visibleFields = fields.filter((field) => activeFilter === "all" ||
    (activeFilter === "unknown" ? !field.creator : String(field.creator?.id) === activeFilter));
  const confirmDeleteField = async (field) => {
    const result = await confirmAction({
      title: "Archive this field?",
      text: `${field.name} will be removed from the active field list.`,
      confirmButtonText: "Archive field",
      cancelButtonText: "Keep field",
    });

    if (!result.isConfirmed) return;
    if (!(await onDeleteField(field.id))) {
      await showErrorAlert("Field not archived", "Check the database connection and try again.");
      return;
    }
    await showSuccessToast("Field archived");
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
      {isAdmin && fields.length > 0 && (
        <section className="field-creator-filter" aria-label="Field creators">
          <div>
            <h2>Field creators</h2>
            <p>See which inspector created each field.</p>
          </div>
          <label>
            <span>Filter by creator</span>
            <select value={activeFilter} onChange={(event) => setCreatorFilter(event.target.value)}>
              <option value="all">All creators</option>
              {creators.map((creator) => (
                <option key={creator.id} value={String(creator.id)}>{creator.name} · {creator.email}</option>
              ))}
              {fields.some((field) => !field.creator) && <option value="unknown">Creator not recorded</option>}
            </select>
          </label>
        </section>
      )}
      {fields.length === 0 ? (
        <section className="empty">
          <span className="empty__icon"><MapIcon size={24} /></span>
          <h2 className="empty__title">Create your first field</h2>
          <p className="empty__text">
            Save a potato field boundary to run satellite analysis and monitor its indices.
          </p>
        </section>
      ) : (
        <section className="fields-grid" aria-label="Saved fields">
          {visibleFields.map((field) => (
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
                  title={`Archive ${field.name}`}
                  aria-label={`Archive ${field.name}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    confirmDeleteField(field);
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </header>
              {fieldFreshness(field.latestClearPassDate).stale && (
                <div className="field-freshness-badge">
                  <AlertTriangle size={15} aria-hidden="true" />
                  <span>Needs updated imagery</span>
                </div>
              )}
              {isAdmin && (
                <div className="field-card__creator">
                  <UserRound size={16} aria-hidden="true" />
                  <span>{field.creator ? <>Created by <strong>{field.creator.name}</strong></> : "Creator not recorded"}</span>
                </div>
              )}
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
