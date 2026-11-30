import { useId } from "react";

type Props = {
  value: string;
  placeholder: string;
  onChange: (title: string) => void;
};

/** Poster title. Empty means the automatic one (race name, GPX name, or city · date). */
export function TitleField({ value, placeholder, onChange }: Props) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id} className="label">
        Title
      </label>
      <input
        id={id}
        className="text-input text-input--wide"
        type="text"
        autoComplete="off"
        maxLength={60}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
