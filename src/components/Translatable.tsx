import { useMyLanguage, useSetLanguage, useProfile, useTranslate } from "../api/aiTools";

/** A message with a Translate link: the translation shows under the original, which stays the one of record. */
export function Translatable({ text }: { text: string }) {
  const to = useMyLanguage();
  const translate = useTranslate();
  if (!text.trim()) return null;
  return (
    <span className="translatable">
      {!translate.data && (
        <button type="button" className="link-like small" disabled={translate.isPending} onClick={() => translate.mutate({ text, to })}>
          {translate.isPending ? "Translating…" : "Translate"}
        </button>
      )}
      {translate.data && (
        <span className="translation" lang={translate.data.to}>
          <span className="muted small">Translated by the assistant: </span>
          {translate.data.text}
        </span>
      )}
      {translate.isError && <span className="muted small"> Couldn't translate it.</span>}
    </span>
  );
}

export const LANGUAGES: { tag: string; name: string }[] = [
  { tag: "en", name: "English" },
  { tag: "es", name: "Español" },
  { tag: "zh-Hans", name: "中文（简体）" },
  { tag: "zh-Hant", name: "中文（繁體）" },
  { tag: "vi", name: "Tiếng Việt" },
  { tag: "tl", name: "Tagalog" },
  { tag: "ar", name: "العربية" },
  { tag: "fr", name: "Français" },
  { tag: "ko", name: "한국어" },
  { tag: "ru", name: "Русский" },
  { tag: "pt", name: "Português" },
  { tag: "hi", name: "हिन्दी" },
  { tag: "ur", name: "اردو" },
  { tag: "pl", name: "Polski" },
];

/** The language messages are translated into for me. */
export function LanguagePicker() {
  const profile = useProfile();
  const save = useSetLanguage();
  return (
    <label className="language-picker small">
      <span className="sr-only">My language</span>
      <select
        aria-label="My language"
        value={profile.data?.language ?? ""}
        disabled={save.isPending}
        onChange={(e) => save.mutate(e.target.value || null)}
      >
        <option value="">Language: browser's</option>
        {LANGUAGES.map((l) => (
          <option key={l.tag} value={l.tag}>
            {l.name}
          </option>
        ))}
      </select>
    </label>
  );
}
