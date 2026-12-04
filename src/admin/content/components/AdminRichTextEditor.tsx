import { useRef } from "react";

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
};

type Format = {
  label: string;
  before: string;
  after: string;
};

const formats: Format[] = [
  { label: "B", before: "**", after: "**" },
  { label: "I", before: "*", after: "*" },
  { label: "H2", before: "## ", after: "" },
  { label: "• List", before: "- ", after: "" },
  { label: "Link", before: "[", after: "](https://)" },
];

export function AdminRichTextEditor({
  id,
  label,
  value,
  onChange,
  placeholder,
}: Props) {
  const textarea = useRef<HTMLTextAreaElement>(null);

  function insertFormat(format: Format) {
    const field = textarea.current;
    if (!field) return;

    const start = field.selectionStart;
    const end = field.selectionEnd;
    const selected = value.slice(start, end);
    const insertion = `${format.before}${selected || "text"}${format.after}`;
    const next = value.slice(0, start) + insertion + value.slice(end);

    onChange(next);

    requestAnimationFrame(() => {
      field.focus();
      const cursor = start + insertion.length;
      field.setSelectionRange(cursor, cursor);
    });
  }

  return (
    <div className="admin-field admin-rich-text-editor">
      <label className="admin-field-label" htmlFor={id}>{label}</label>
      <div className="admin-rich-text-toolbar" role="toolbar" aria-label={label}>
        {formats.map((format) => (
          <button
            key={format.label}
            type="button"
            onClick={() => insertFormat(format)}
            title={format.label}
          >
            {format.label}
          </button>
        ))}
      </div>
      <textarea
        ref={textarea}
        id={id}
        className="admin-input"
        rows={7}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
      <p className="admin-field-hint">Markdown: **bold**, *italic*, ## heading, - list</p>
    </div>
  );
}
