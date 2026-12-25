import { useEffect, useRef, useState } from "react";
import { useVoiceRepair, type VoiceDraft } from "../api/batch7";
import { ErrorBox } from "../components/ui";

const LONGEST = 120; // seconds

/** Says the problem out loud instead of typing it. It fills in the form to check; it sends nothing. */
export function VoiceNote({ propertyId, onDraft }: { propertyId: string; onDraft: (d: VoiceDraft) => void }) {
  const read = useVoiceRepair(propertyId);
  const recorder = useRef<MediaRecorder | null>(null);
  const [seconds, setSeconds] = useState<number>();
  const [problem, setProblem] = useState<string>();
  const recording = seconds !== undefined;

  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => setSeconds((s) => (s === undefined ? s : s + 1)), 1000);
    return () => clearInterval(t);
  }, [recording]);
  useEffect(() => {
    if ((seconds ?? 0) >= LONGEST) recorder.current?.stop();
  }, [seconds]);
  // Leaving the page turns the microphone off, and nothing is sent
  useEffect(
    () => () => {
      const r = recorder.current;
      if (r && r.state !== "inactive") {
        r.onstop = null;
        r.stop();
        r.stream.getTracks().forEach((t) => t.stop());
      }
    },
    [],
  );

  // Not every browser can record, and none does on a page without https
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return null;

  async function start() {
    setProblem(undefined);
    read.reset();
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setProblem("The microphone can't be used. Allow it for this site in your browser, or type it below.");
      return;
    }
    const r = new MediaRecorder(stream);
    const parts: Blob[] = [];
    r.ondataavailable = (e) => parts.push(e.data);
    r.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      setSeconds(undefined);
      read.mutate(new Blob(parts, { type: r.mimeType || "audio/webm" }), { onSuccess: onDraft });
    };
    recorder.current = r;
    r.start();
    setSeconds(0);
  }

  return (
    <div className="stack">
      <div className="row">
        {recording ? (
          <button type="button" className="button small danger" onClick={() => recorder.current?.stop()}>
            Stop ({Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")})
          </button>
        ) : (
          <button type="button" className="button small" disabled={read.isPending} onClick={() => void start()}>
            {read.isPending ? "Listening to it…" : "Say it instead"}
          </button>
        )}
        <span className="muted small">
          {recording ? "Say what's wrong and where, in any language." : "The recording fills in the form and isn't kept."}
        </span>
      </div>
      {problem && <p className="notice warn">{problem}</p>}
      {read.isError && <ErrorBox error={read.error} />}
      {read.data && (
        <p className="notice info" role="status">
          Heard: “{read.data.transcript}” Check the form before sending it.
        </p>
      )}
    </div>
  );
}
