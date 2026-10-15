import { useRef, useState } from "react";
import { UploadCloud } from "lucide-react";

export function VideoUploadZone({ onFilesSelected, inputRef }) {
  const [dragActive, setDragActive] = useState(false);
  const internalRef = useRef(null);
  const resolvedRef = inputRef || internalRef;

  const handleFiles = (event) => {
    const files = event.target.files || event.dataTransfer?.files;
    if (files && files.length) {
      onFilesSelected?.(files);
    }
    if (event.target) event.target.value = "";
  };

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragActive(false);
        handleFiles(event);
      }}
      onClick={() => resolvedRef.current?.click()}
      className={`cursor-pointer rounded-xl border border-dashed p-6 text-center transition-colors ${dragActive ? "border-primary bg-primary/5" : "border-border bg-secondary/30"}`}
    >
      <input
        ref={resolvedRef}
        type="file"
        accept=".mp4,.avi,.mov,.mkv,video/mp4,video/x-msvideo,video/quicktime,video/x-matroska"
        multiple
        className="hidden"
        onChange={handleFiles}
      />
      <div className="flex flex-col items-center justify-center gap-3">
        <span className="grid size-10 place-items-center rounded-md border border-border bg-background text-primary">
          <UploadCloud className="size-5" aria-hidden="true" />
        </span>
        <div>
          <p className="font-mono text-sm font-semibold text-foreground">Drop video files here</p>
          <p className="mt-1 text-xs text-muted-foreground">MP4, AVI, MOV, MKV • Multi-video upload supported</p>
        </div>
      </div>
    </div>
  );
}

export default VideoUploadZone;
