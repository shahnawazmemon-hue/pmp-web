import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router";
import { useAuth } from "react-oidc-context";
import { ScreeningReportView } from "../components/ScreeningReportView";
import { ErrorBox, Loading } from "../components/ui";
import { dateTime, money } from "../lib/format";
import { useCardSetup, useConsent, useMyScreening, useMyScreeningReport, type ConsentForm, type MyScreening } from "./api";
import { CHECKS } from "../api/screening";

/**
 * The applicant's side of a screening: read what will be checked and by whom, agree, give the details
 * the screening service needs and pay the fee. Later, the outcome and their own copy of the report.
 */
export function ScreeningPage() {
  const { id = "" } = useParams();
  const auth = useAuth();
  const screening = useMyScreening(id, auth.isAuthenticated);
  if (!auth.isAuthenticated) {
    return (
      <div className="center-card">
        <h1>Screening</h1>
        <p>Sign in with the account you applied with.</p>
        <button className="button primary" onClick={() => void auth.signinRedirect({ state: { returnTo: `/homes/screenings/${id}` } })}>
          Sign in
        </button>
      </div>
    );
  }
  if (screening.isPending) return <Loading what="the screening" />;
  if (screening.isError) return <ErrorBox error={screening.error} />;
  const s = screening.data;
  return (
    <section>
      <h1>Credit and background check</h1>
      <p className="muted">For your application: {s.listingTitle}</p>
      <Body screening={s} />
    </section>
  );
}

function Body({ screening: s }: { screening: MyScreening }) {
  switch (s.status) {
    case "AWAITING_APPLICANT":
    case "PAYMENT_FAILED":
      return <ConsentStep screening={s} />;
    case "PAID":
    case "ORDERED":
      return <p>Thank you. The screening service is preparing the report; this page updates by itself.</p>;
    case "COMPLETE":
      return <Complete screening={s} />;
    case "CANCELLED":
      return <p>The property manager called this screening off{s.failure ? `: ${s.failure.toLowerCase()}` : ""}. Nothing more is needed.</p>;
    case "EXPIRED":
      return <p>This request expired. Ask the property manager for a new one if you still want to go ahead.</p>;
    case "FAILED":
      return <p>The screening could not be completed{s.failure ? ` (${s.failure.toLowerCase()})` : ""}. The property manager has been told.</p>;
  }
}

function Complete({ screening: s }: { screening: MyScreening }) {
  const [open, setOpen] = useState(false);
  const report = useMyScreeningReport(s.id, open);
  return (
    <>
      <p>Complete{s.completedAt ? ` on ${dateTime(s.completedAt)}` : ""}. The property manager has the report and will be in touch.</p>
      <button className="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {open ? "Hide my report" : "See my report"}
      </button>
      {open && report.isPending && <Loading what="your report" />}
      {open && report.isError && <ErrorBox error={report.error} />}
      {open && report.data && <ScreeningReportView report={report.data} />}
      <p className="muted small">
        If anything in it is wrong, you can dispute it with the screening service: {s.disclosure.providerContact}
      </p>
    </>
  );
}

const EMPTY: ConsentForm = {
  agree: false,
  signature: "",
  firstName: "",
  middleName: "",
  lastName: "",
  dateOfBirth: "",
  ssn: "",
  street: "",
  city: "",
  state: "",
  postalCode: "",
};

function ConsentStep({ screening: s }: { screening: MyScreening }) {
  const paid = s.fee.amount > 0;
  const [form, setForm] = useState<ConsentForm>(EMPTY);
  const [key] = useState(() => crypto.randomUUID());
  const card = useCardRef();
  const setup = useCardSetup(s.id, paid);
  const consent = useConsent(s.id);
  const [fakeCard, setFakeCard] = useState("fake_tok_visa");
  const [cardError, setCardError] = useState<string>();
  const set = (k: keyof ConsentForm) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setCardError(undefined);
    let providerToken: string | undefined;
    if (paid) {
      if (setup.data?.provider === "stripe") {
        try {
          providerToken = await card.confirm(setup.data.clientSecret ?? "");
        } catch (err) {
          setCardError(err instanceof Error ? err.message : "The card could not be added");
          return;
        }
      } else {
        providerToken = fakeCard;
      }
    }
    consent.mutate({ form: { ...form, providerToken }, key });
  }

  return (
    <>
      {s.status === "PAYMENT_FAILED" && (
        <p className="notice error">{s.failure ?? "The card was declined."} Try again, with another card if needed.</p>
      )}
      <p>
        It includes: {CHECKS.filter((c) => s.checks.includes(c.check)).map((c) => c.label.toLowerCase()).join(", ")}.
        {paid && ` The fee is ${money(s.fee.amount, s.fee.currency)}.`} Please complete it by {dateTime(s.expiresAt)}.
      </p>
      <h2>Disclosure</h2>
      <div className="consent-text">{s.disclosure.text}</div>
      <p className="muted small">Screening service: {s.disclosure.providerContact}</p>

      <form className="consent-form" onSubmit={(e) => void submit(e)}>
        <h2>Your details</h2>
        <div className="two">
          <label>
            First name
            <input value={form.firstName} onChange={set("firstName")} required autoComplete="given-name" />
          </label>
          <label>
            Last name
            <input value={form.lastName} onChange={set("lastName")} required autoComplete="family-name" />
          </label>
        </div>
        <label>
          Middle name (if any)
          <input value={form.middleName} onChange={set("middleName")} autoComplete="additional-name" />
        </label>
        <div className="two">
          <label>
            Date of birth
            <input type="date" value={form.dateOfBirth} onChange={set("dateOfBirth")} required autoComplete="bday" />
          </label>
          <label>
            Social Security number
            <input
              value={form.ssn}
              onChange={set("ssn")}
              required
              inputMode="numeric"
              autoComplete="off"
              placeholder="123-45-6789"
              pattern="\d{3}-?\d{2}-?\d{4}"
            />
          </label>
        </div>
        <label>
          Current street address
          <input value={form.street} onChange={set("street")} required autoComplete="street-address" />
        </label>
        <div className="two">
          <label>
            City
            <input value={form.city} onChange={set("city")} required autoComplete="address-level2" />
          </label>
          <div className="two">
            <label>
              State
              <input value={form.state} onChange={set("state")} required maxLength={2} placeholder="IL" autoComplete="address-level1" />
            </label>
            <label>
              ZIP
              <input value={form.postalCode} onChange={set("postalCode")} required autoComplete="postal-code" />
            </label>
          </div>
        </div>

        {paid && (
          <>
            <h2>Pay {money(s.fee.amount, s.fee.currency)}</h2>
            {setup.isPending && <Loading what="the card form" />}
            {setup.isError && <ErrorBox error={setup.error} />}
            {setup.data?.provider === "stripe" && <StripeCard publishableKey={setup.data.publishableKey ?? ""} card={card} />}
            {setup.data && setup.data.provider !== "stripe" && (
              <label>
                Test card (no money moves)
                <select value={fakeCard} onChange={(e) => setFakeCard(e.target.value)}>
                  <option value="fake_tok_visa">Visa ending 4242</option>
                  <option value="fake_tok_declined">A card that is declined</option>
                </select>
              </label>
            )}
            {cardError && <p className="notice error">{cardError}</p>}
          </>
        )}

        <label className="inline">
          <input type="checkbox" checked={form.agree} onChange={set("agree")} required /> I have read the disclosure and
          authorize this screening.
        </label>
        <label>
          Sign by typing your full name
          <input value={form.signature} onChange={set("signature")} required minLength={3} />
        </label>
        <button className="button primary" disabled={consent.isPending || (paid && !setup.data)}>
          {consent.isPending ? "Sending…" : paid ? `Agree and pay ${money(s.fee.amount, s.fee.currency)}` : "Agree"}
        </button>
        {consent.isError && <ErrorBox error={consent.error} />}
        <p className="muted small">Your Social Security number goes to the screening service and is not kept here.</p>
      </form>
    </>
  );
}

// ---- Stripe's card form, loaded only when the card is taken by Stripe ----

interface StripeCardElement {
  mount(el: HTMLElement): void;
  destroy(): void;
}
interface StripeLike {
  elements(): { create(type: "card"): StripeCardElement };
  confirmCardSetup(
    secret: string,
    data: { payment_method: { card: StripeCardElement } },
  ): Promise<{ setupIntent?: { id: string }; error?: { message?: string } }>;
}
declare global {
  interface Window {
    Stripe?: (key: string) => StripeLike;
  }
}

interface CardRef {
  stripe?: StripeLike;
  element?: StripeCardElement;
  confirm(secret: string): Promise<string>;
}

function useCardRef(): CardRef {
  const [card] = useState<CardRef>(() => {
    const holder: CardRef = {
      async confirm(secret: string): Promise<string> {
        const stripe: StripeLike | undefined = holder.stripe;
        const element: StripeCardElement | undefined = holder.element;
        if (!stripe || !element) throw new Error("The card form is still loading");
        const result: { setupIntent?: { id: string }; error?: { message?: string } } = await stripe.confirmCardSetup(secret, {
          payment_method: { card: element },
        });
        if (result.error || !result.setupIntent) throw new Error(result.error?.message ?? "The card could not be added");
        return result.setupIntent.id;
      },
    };
    return holder;
  });
  return card;
}

function loadStripe(): Promise<NonNullable<Window["Stripe"]>> {
  if (window.Stripe) return Promise.resolve(window.Stripe);
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://js.stripe.com/v3/";
    script.onload = () => (window.Stripe ? resolve(window.Stripe) : reject(new Error("Stripe did not load")));
    script.onerror = () => reject(new Error("Stripe did not load"));
    document.head.appendChild(script);
  });
}

function StripeCard({ publishableKey, card }: { publishableKey: string; card: CardRef }) {
  const host = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string>();
  useEffect(() => {
    let element: StripeCardElement | undefined;
    loadStripe()
      .then((Stripe) => {
        const stripe = Stripe(publishableKey);
        element = stripe.elements().create("card");
        if (host.current) element.mount(host.current);
        card.stripe = stripe;
        card.element = element;
      })
      .catch((e: Error) => setError(e.message));
    return () => element?.destroy();
  }, [publishableKey, card]);
  return (
    <>
      <div className="card-element" ref={host} />
      {error && <p className="notice error">{error}</p>}
    </>
  );
}
