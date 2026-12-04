import { useState } from "react";
import type { ChangeEvent } from "react";
import { supabase } from "../../../infrastructure/supabase/client";

type Props = {
  id: string;
  label: string;
  value?: string;
  projectId: string;
  storagePath?: string;
  hint: string;
  uploadError: string;
  onChange: (value: string) => void;
};

const BUCKET = "portfolio-project-media";
const MAX_SIZE = 10 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];

export function AdminImageUpload({
  id,
  label,
  value,
  projectId,
  storagePath,
  hint,
  uploadError,
  onChange,
}: Props) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [dimensions, setDimensions] = useState("");

  async function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setError("");
    setDimensions("");

    if (!ALLOWED_TYPES.includes(file.type) || file.size > MAX_SIZE) {
      setError(uploadError);
      return;
    }

    if (!supabase) {
      setError(uploadError);
      return;
    }

    setUploading(true);
    try {
      const safeBasePath = (storagePath ?? projectId)
        .split("/")
        .filter(Boolean)
        .map((segment) => segment.replace(/[^a-zA-Z0-9_-]/g, "-"))
        .join("/");
      const extension = file.type.split("/")[1].replace("jpeg", "jpg");
      const path = `${safeBasePath}/${crypto.randomUUID()}.${extension}`;

      const { error: storageError } = await supabase.storage
        .from(BUCKET)
        .upload(path, file, {
          cacheControl: "3600",
          upsert: false,
          contentType: file.type,
        });

      if (storageError) throw storageError;

      const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
      onChange(data.publicUrl);
    } catch {
      setError(uploadError);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="admin-field admin-image-upload">
      <label className="admin-field-label" htmlFor={id}>{label}</label>
      <input
        id={id}
        className="admin-input"
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        disabled={uploading}
        onChange={handleUpload}
      />
      <p className="admin-field-hint">{uploading ? "Uploading..." : hint}</p>
      {error && <p className="admin-field-error" role="alert">{error}</p>}
      {value && (
        <div className="admin-image-upload-preview">
          <img
            src={value}
            alt=""
            onLoad={(event) => {
              const image = event.currentTarget;
              setDimensions(`${image.naturalWidth} × ${image.naturalHeight} px`);
            }}
            onError={() => setDimensions("")}
          />
          <div className="admin-image-upload-meta">
            <span>{dimensions || "—"}</span>
            <button type="button" onClick={() => {
              onChange("");
              setDimensions("");
            }}>
              Remove image
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
