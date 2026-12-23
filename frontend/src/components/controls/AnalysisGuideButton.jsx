import { useId, useRef } from "react";
import { CircleHelp, Leaf, X } from "lucide-react";

export default function AnalysisGuideButton({ guide, label }) {
  const dialogRef = useRef(null);
  const titleId = useId();

  return (
    <>
      <button
        type="button"
        className="analysis-help-button"
        aria-label={`About ${label}`}
        aria-haspopup="dialog"
        onClick={() => dialogRef.current?.showModal()}
      >
        <CircleHelp size={20} />
      </button>
      <dialog
        ref={dialogRef}
        className="analysis-guide"
        aria-labelledby={titleId}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialogRef.current?.close();
        }}
      >
        <div className="analysis-guide__body">
          <header className="analysis-guide__header">
            <span className="analysis-guide__icon"><Leaf size={19} /></span>
            <button
              type="button"
              className="analysis-help-button"
              aria-label="Close guide"
              onClick={() => dialogRef.current?.close()}
            >
              <X size={19} />
            </button>
          </header>
          <p className="analysis-guide__eyebrow">Field guide</p>
          <h2 id={titleId}>{guide.name}</h2>
          <p>{guide.meaning}</p>
          {guide.formula && (
            <div className="analysis-guide__formula">
              <span>Index formula</span>
              <strong>{guide.formula}</strong>
              <p>{guide.bands}</p>
            </div>
          )}
          <h3>How to read it</h3>
          <p>{guide.reading}</p>
          <h3>How it is calculated</h3>
          <ol>
            {guide.steps.map((step) => <li key={step}>{step}</li>)}
          </ol>
          <aside className="analysis-guide__note">{guide.caution}</aside>
          <button type="button" className="btn btn--primary" onClick={() => dialogRef.current?.close()}>
            Got it
          </button>
        </div>
      </dialog>
    </>
  );
}
