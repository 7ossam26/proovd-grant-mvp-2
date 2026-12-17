import { useEffect, useRef, useState } from "react";
import { DEFAULT_THUMBNAIL_CROP, type ThumbnailCrop } from "@proovd/shared";
import { PictureCrop, PICTURE_FRAMES } from "../components/PictureCrop.js";

export function Picture({
  name,
  value,
  change,
  initialFile,
  cancel,
}: {
  initialFile?: File;
  cancel?: () => void;
  name: string;
  value: string;
  change: (s: string) => void;
}) {
  const [source, setSource] = useState("");
  useEffect(() => {
    if (initialFile) setSource(URL.createObjectURL(initialFile));
  }, [initialFile]);
  const [crop, setCrop] = useState<ThumbnailCrop | null>(null);
  const [error, setError] = useState("");
  const image = useRef<HTMLImageElement>(null);
  const frame = name === "visuals" ? "wide" : "square";
  const saved = value.startsWith("data:image/jpeg;base64,");
  useEffect(
    () => () => {
      if (source) URL.revokeObjectURL(source);
    },
    [source],
  );
  function save() {
    const photo = image.current;
    if (!photo?.naturalWidth) return;
    const c = crop ?? DEFAULT_THUMBNAIL_CROP;
    const canvas = document.createElement("canvas");
    const width = (canvas.width = frame === "wide" ? 960 : 384);
    const height = (canvas.height = Math.round(width / PICTURE_FRAMES[frame]));
    const fill = c.fit === "cover";
    const scale =
      (fill ? Math.max : Math.min)(
        width / photo.naturalWidth,
        height / photo.naturalHeight,
      ) * (fill ? c.zoom / 100 : 1);
    const w = photo.naturalWidth * scale,
      h = photo.naturalHeight * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx)
      return setError("We couldn’t open the editor. Try a different browser.");
    ctx.fillStyle =
      getComputedStyle(document.documentElement)
        .getPropertyValue("--white")
        .trim() || "#fafafa";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(
      photo,
      (width - w) * (fill ? c.x / 100 : 0.5),
      (height - h) * (fill ? c.y / 100 : 0.5),
      w,
      h,
    );
    for (const quality of [0.91, 0.8, 0.66, 0.5, 0.35]) {
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.length <= 280000) {
        change(data);
        setSource("");
        setError("");
        return;
      }
    }
    setError("Try a smaller picture.");
  }
  return (
    <div className="pilot-upload">
      {saved && !source && (
        <img className="pilot-picture" src={value} alt={"Selected " + name} />
      )}
      {(!initialFile || !source) && (
        <label className="pilot-file">
          {saved
            ? "Change Picture"
            : name === "avatar"
              ? "Upload Photo"
              : "Upload Picture"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              if (
                !/^image\/(jpeg|png|webp)$/.test(file.type) ||
                file.size > 10 * 1024 * 1024
              ) {
                setError("Choose a JPG, PNG or WebP up to 10 MB.");
                return;
              }
              setCrop(null);
              setSource(URL.createObjectURL(file));
              setError("");
            }}
          />
        </label>
      )}
      {source && (
        <>
          <img
            ref={image}
            hidden
            src={source}
            alt=""
            onError={() => {
              setSource("");
              setError("That picture couldn’t open. Choose another one.");
            }}
          />
          <PictureCrop
            src={source}
            frame={frame}
            crop={crop}
            onChange={setCrop}
          />
          <button type="button" onClick={save}>
            Use Picture
          </button>
          <button
            type="button"
            onClick={() => {
              setSource("");
              cancel?.();
              setError("");
            }}
          >
            Cancel
          </button>
        </>
      )}
      {saved && !source && (
        <button type="button" onClick={() => change("")}>
          Remove Picture
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
