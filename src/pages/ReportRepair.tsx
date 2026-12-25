import { useState } from "react";
import { useNavigate } from "react-router";
import { useFirstAid, useReportRepair, type FirstAidAdvice } from "../api/aiTools";
import { useAssistant } from "../api/assistant";
import { usePropertyNames } from "../api/queries";
import { ErrorBox } from "../components/ui";
import { label } from "../lib/format";
import { VoiceNote } from "./VoiceNote";

const TRADES = ["PLUMBING", "ELECTRICAL", "HVAC", "APPLIANCE", "CARPENTRY", "PAINTING", "ROOFING", "PEST_CONTROL", "LOCKSMITH",
  "CLEANING", "LANDSCAPING", "GENERAL"];

/**
 * Reporting a repair on a property, for staff and homeowners. "Quick help first" asks the assistant
 * what's safe to try now, and whether a visit may not be needed; the request goes in either way.
 */
export function ReportRepair({ onDone }: { onDone: () => void }) {
  const navigate = useNavigate();
  const places = usePropertyNames();
  const assistant = useAssistant();
  const help = useFirstAid();
  const report = useReportRepair();
  const [propertyId, setPropertyId] = useState(() => (places.size === 1 ? [...places.keys()][0]! : ""));
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("GENERAL");
  const [urgency, setUrgency] = useState("ROUTINE");
  const [advice, setAdvice] = useState<FirstAidAdvice>();
  const [fixed, setFixed] = useState(false);
  const chosen = propertyId || (places.size === 1 ? [...places.keys()][0]! : "");

  if (fixed) {
    return (
      <section className="panel">
        <p>Glad it's sorted. Nothing was reported.</p>
        <button className="button small" onClick={onDone}>
          Close
        </button>
      </section>
    );
  }
  return (
    <section className="panel stack" aria-labelledby="report-title">
      <h2 id="report-title">Report a repair</h2>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          report.mutate(
            { propertyId: chosen, category, urgency, title: title.trim(), description: description.trim() || undefined },
            { onSuccess: (r) => navigate(`/maintenance/${r.id}`) },
          );
        }}
      >
        {places.size > 1 && (
          <label>
            Property{" "}
            <select value={propertyId} onChange={(e) => setPropertyId(e.target.value)} required>
              <option value="">Choose…</option>
              {[...places].map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        )}
        {assistant.data?.voice && chosen && (
          <VoiceNote
            propertyId={chosen}
            onDraft={(d) => {
              setTitle(d.title);
              setDescription(d.description);
              setCategory(d.trade);
              setUrgency(d.urgency);
            }}
          />
        )}
        <label className="stack">
          What's wrong
          <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} placeholder="Kitchen sink is leaking" />
        </label>
        <label className="stack">
          Details
          <textarea rows={3} maxLength={4000} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        {assistant.data?.enabled && chosen && (
          <div className="row">
            <button
              type="button"
              className="button small"
              disabled={help.isPending || !title.trim()}
              onClick={() =>
                help.mutate(
                  { propertyId: chosen, description: `${title}\n${description}`.trim() },
                  {
                    onSuccess: (a) => {
                      setAdvice(a);
                      setCategory(a.trade);
                      setUrgency(a.urgency);
                    },
                  },
                )
              }
            >
              {help.isPending ? "Thinking…" : "Quick help first"}
            </button>
          </div>
        )}
        {help.isError && <ErrorBox error={help.error} />}
        {advice && (
          <div className={advice.danger ? "notice error" : "notice info"} role="status">
            {advice.danger && <p><strong>{advice.dangerAdvice ?? "Get everyone out and call for help."}</strong></p>}
            {advice.steps.length > 0 && (
              <ol>
                {advice.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            )}
            {advice.oftenFixedWithoutVisit && (
              <p>
                This is often sorted without a visit.{" "}
                <button type="button" className="button small" onClick={() => setFixed(true)}>
                  That fixed it
                </button>
              </p>
            )}
          </div>
        )}
        <div className="row">
          <label>
            Trade{" "}
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {TRADES.map((t) => (
                <option key={t} value={t}>
                  {label(t)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Urgency{" "}
            <select value={urgency} onChange={(e) => setUrgency(e.target.value)}>
              <option value="EMERGENCY">Emergency</option>
              <option value="URGENT">Urgent</option>
              <option value="ROUTINE">Routine</option>
            </select>
          </label>
        </div>
        <div className="row">
          <button className="button primary small" disabled={report.isPending || !chosen || !title.trim()}>
            {report.isPending ? "Sending…" : "Report it"}
          </button>
          <button type="button" className="button small" onClick={onDone}>
            Cancel
          </button>
        </div>
        {report.isError && <ErrorBox error={report.error} />}
      </form>
    </section>
  );
}
