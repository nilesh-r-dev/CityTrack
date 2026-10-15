import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Film, LoaderCircle, Play, Pause, Square, RotateCcw, UploadCloud } from "lucide-react";

import { ActivityTimeline } from "@/components/ActivityTimeline";
import { BatchProgress } from "@/components/BatchProgress";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { ProcessingCard } from "@/components/ProcessingCard";
import { VideoQueue } from "@/components/VideoQueue";
import { VideoUploadZone } from "@/components/VideoUploadZone";
import { api, toErrorMessage } from "@/services/api";

function buildVideoRecord(file, index, camera) {
  return {
    id: `${file.name}-${index}-${Date.now()}`,
    file,
    name: file.name,
    camera_id: camera?.id ?? "CAM_01",
    camera: camera?.name ?? "Camera 1",
    lat: camera?.lat,
    lng: camera?.lng,
    status: "Waiting",
    progress: 0,
    currentFrame: 0,
    totalFrames: 10000,
    vehiclesDetected: 0,
    platesFound: 0,
    ocrRate: 0,
    eta: "—",
  };
}

const VIDEO_QUEUE_STORAGE_KEY = "city-track-video-queue-v1";
const VIDEO_ACTIVITY_STORAGE_KEY = "city-track-video-activity-v1";

export function RecordedVideoProcessingPage() {
  const [queue, setQueue] = useState([]);
  const [activity, setActivity] = useState([]);
  const [cameras, setCameras] = useState([]);
  const [processingState, setProcessingState] = useState("idle");
  const [resultSummary, setResultSummary] = useState(null);
  const inputRef = useRef(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    let isMounted = true;
    api.getCameras().then((availableCameras) => {
      if (isMounted) setCameras(availableCameras);
    }).catch((error) => {
      if (isMounted) {
        setActivity((prev) => [{
          id: `evt-${Date.now()}`,
          message: `Unable to load camera locations: ${toErrorMessage(error)}`,
          timestamp: new Date().toISOString(),
        }, ...prev].slice(0, 10));
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (cameras.length === 0) return;
    setQueue((prev) => prev.map((video) => {
      const camera = cameras.find((candidate) => candidate.id === video.camera_id) ?? cameras[0];
      return {
        ...video,
        camera_id: camera.id,
        camera: camera.name ?? camera.id,
        lat: camera.lat,
        lng: camera.lng,
      };
    }));
  }, [cameras]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const savedActivity = window.localStorage.getItem(VIDEO_ACTIVITY_STORAGE_KEY);
      if (savedActivity) setActivity(JSON.parse(savedActivity));

      // File objects cannot be restored from localStorage. Remove the old
      // metadata-only queue so it cannot be mistaken for usable uploads.
      window.localStorage.removeItem(VIDEO_QUEUE_STORAGE_KEY);
    } catch {
      setQueue([]);
      setActivity([]);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(VIDEO_ACTIVITY_STORAGE_KEY, JSON.stringify(activity));
  }, [activity]);

  const uploadFiles = (files) => {
    const valid = Array.from(files).filter((file) => /video\/(mp4|avi|mov|mkv)/i.test(file.type) || /\.(mp4|avi|mov|mkv)$/i.test(file.name));
    const next = valid.map((file, index) => buildVideoRecord(file, index, cameras[index % Math.max(cameras.length, 1)]));
    if (next.length > 0) {
      setQueue(next);
      setResultSummary(null);
    }
    setActivity((prev) => [
      ...next.map((video) => ({
        id: `${video.id}-upload`,
        message: `${video.name} uploaded to ${video.camera}.`,
        timestamp: new Date().toISOString(),
      })),
      ...prev,
    ].slice(0, 10));
  };

  const startAnalysis = async () => {
    if (queue.length === 0) return;

    const files = queue.map((video) => video.file).filter(Boolean);
    if (files.length === 0) {
      setActivity((prev) => [{
        id: `evt-${Date.now()}`,
        message: "Processing failed: no valid video files were loaded.",
        timestamp: new Date().toISOString(),
      }, ...prev].slice(0, 10));
      return;
    }

    setProcessingState("processing");
    setResultSummary(null);
    setActivity((prev) => [{
      id: `evt-${Date.now()}`,
      message: "Processing started across the uploaded CCTV batch.",
      timestamp: new Date().toISOString(),
    }, ...prev].slice(0, 10));

    setQueue((prev) => prev.map((video, index) => ({
      ...video,
      status: index === 0 ? "Processing" : "Waiting",
      progress: index === 0 ? 0 : 0,
      currentFrame: 0,
      vehiclesDetected: 0,
      platesFound: 0,
      ocrRate: 0,
      eta: "—",
    })));

    try {
      await api.healthCheck();

      const processingResult = await api.processVideos({
        videos: queue.map((video) => video.name),
        files,
        cameraIds: queue.map((video) => video.camera_id),
        cameraMetadata: Object.fromEntries(
          queue
            .filter((video) => Number.isFinite(video.lat) && Number.isFinite(video.lng))
            .map((video) => [video.camera_id, { lat: video.lat, lng: video.lng }]),
        ),
      });

      if (processingResult?.ok === false) {
        throw new Error(processingResult.message || "Video analysis failed in the backend.");
      }
      await queryClient.invalidateQueries({ queryKey: ["vehicles", "detected"] });

      const processedCount = processingResult?.processed ?? queue.length;
      const videoResults = Array.isArray(processingResult?.results) ? processingResult.results : [];

      setQueue((prev) => prev.map((video, index) => {
        const detections = videoResults[index]?.detections || [];
        const detectedPlates = [...new Set(
          detections
            .map((event) => event.plate_number?.trim().toUpperCase())
            .filter(Boolean),
        )];
        return {
          ...video,
          status: videoResults[index]?.warning || detections.length === 0
            ? "Completed with warning"
            : "Completed",
          progress: 100,
          currentFrame: 100,
          vehiclesDetected: detections.length,
          platesFound: detectedPlates.length,
          detectedPlates,
          ocrRate: detections.length ? 100 : 0,
          eta: "Completed",
        };
      }));

      const detectedEvents = videoResults.flatMap((result) => result.detections || []);
      const uniquePlates = new Set(
        detectedEvents
          .map((event) => event.plate_number?.trim().toUpperCase())
          .filter(Boolean),
      );
      setResultSummary({
        totalVehiclesDetected: detectedEvents.length,
        uniqueNumberPlates: uniquePlates.size,
        duplicateDetections: detectedEvents.length - uniquePlates.size,
        blacklistedVehicleMatches: 0,
        processingTime: "—",
      });

      setActivity((prev) => [{
        id: `evt-${Date.now()}`,
        message: processingResult?.message || `Processed ${processedCount} video(s) successfully.`,
        timestamp: new Date().toISOString(),
      }, ...prev].slice(0, 10));

      setProcessingState("idle");
    } catch (error) {
      setProcessingState("idle");
      setQueue((prev) => prev.map((video) => ({ ...video, status: "Failed" })));
      setActivity((prev) => [{
        id: `evt-${Date.now()}`,
        message: `Processing failed: ${toErrorMessage(error)}`,
        timestamp: new Date().toISOString(),
      }, ...prev].slice(0, 10));
    }
  };

  const pauseProcessing = () => {
    setProcessingState("paused");
    setQueue((prev) => prev.map((video) => (video.status === "Processing" ? { ...video, status: "Paused" } : video)));
  };

  const resumeProcessing = () => {
    setProcessingState("processing");
    setQueue((prev) => prev.map((video) => (video.status === "Paused" ? { ...video, status: "Processing" } : video)));
  };

  const stopProcessing = () => {
    setProcessingState("stopped");
    setQueue((prev) => prev.map((video) => ({ ...video, status: video.status === "Processing" ? "Stopped" : video.status })));
  };

  const clearQueue = () => {
    setQueue([]);
    setResultSummary(null);
    setProcessingState("idle");
    setActivity((prev) => [{
      id: `evt-${Date.now()}`,
      message: "Video queue cleared and reset to standby.",
      timestamp: new Date().toISOString(),
    }, ...prev].slice(0, 10));
  };

  const updateCamera = (id, cameraId) => {
    const camera = cameras.find((candidate) => candidate.id === cameraId);
    setQueue((prev) => prev.map((video) => (
      video.id === id
        ? {
            ...video,
            camera_id: cameraId,
            camera: camera?.name ?? cameraId,
            lat: camera?.lat,
            lng: camera?.lng,
          }
        : video
    )));
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Operations / Recorded CCTV"
        title="Recorded Video Processing"
        subtitle="Batch analysis for recorded CCTV footage across city cameras"
      />

      <section className="glass-panel overflow-hidden">
        <div className="panel-head">
          <h2 className="data-label">Multi-video upload</h2>
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
            {queue.length} queued
          </span>
        </div>

        <div className="space-y-4 p-4">
          <VideoUploadZone
            onFilesSelected={uploadFiles}
            inputRef={inputRef}
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={startAnalysis}
              disabled={processingState === "processing"}
              className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              {processingState === "processing" ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="size-4" aria-hidden="true" />
              )}
              {processingState === "processing" ? "Processing..." : "Start Analysis"}
            </button>
            <button
              type="button"
              onClick={pauseProcessing}
              className="inline-flex items-center gap-2 rounded-md border border-input bg-secondary px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-secondary/80"
            >
              <Pause className="size-4" aria-hidden="true" />
              Pause
            </button>
            <button
              type="button"
              onClick={resumeProcessing}
              className="inline-flex items-center gap-2 rounded-md border border-input bg-secondary px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-secondary/80"
            >
              <UploadCloud className="size-4" aria-hidden="true" />
              Resume
            </button>
            <button
              type="button"
              onClick={stopProcessing}
              className="inline-flex items-center gap-2 rounded-md border border-input bg-secondary px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-secondary/80"
            >
              <Square className="size-4" aria-hidden="true" />
              Stop
            </button>
            <button
              type="button"
              onClick={clearQueue}
              className="inline-flex items-center gap-2 rounded-md border border-input bg-secondary px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-secondary/80"
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              Clear Queue
            </button>
          </div>

          {processingState === "processing" ? (
            <div className="flex items-center gap-2 rounded-md border border-primary/30 bg-primary/10 px-3 py-2 text-sm text-primary" role="status" aria-live="polite">
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              <span>Video analysis is in progress. Please wait for the backend to finish.</span>
            </div>
          ) : null}
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(280px,0.9fr)]">
        <section className="glass-panel overflow-hidden">
          <div className="panel-head">
            <h2 className="data-label">Batch workflow</h2>
          </div>
          <div className="p-4">
            {queue.length === 0 ? (
              <EmptyState
                icon={Film}
                title="No videos queued."
                description="Upload recorded footage to begin a sequential ANPR analysis batch."
              />
            ) : (
              <BatchProgress items={queue.map((video) => video.name)} />
            )}
          </div>
        </section>

        <section className="glass-panel overflow-hidden">
          <div className="panel-head">
            <h2 className="data-label">Operational timeline</h2>
          </div>
          <div className="p-4">
            <ActivityTimeline items={activity} />
          </div>
        </section>
      </div>

      <section className="glass-panel overflow-hidden">
        <div className="panel-head">
          <h2 className="data-label">Processing queue</h2>
        </div>
        <div className="p-4">
          {queue.length === 0 ? (
            <EmptyState
              icon={Film}
              title="Upload video files to populate the queue."
              description="Each video will be assigned to a camera and processed sequentially."
            />
          ) : (
            <VideoQueue videos={queue} cameras={cameras} onCameraChange={updateCamera} />
          )}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {queue.length === 0 ? (
          <div className="glass-panel lg:col-span-2 xl:col-span-3">
            <EmptyState
              icon={Film}
              title="No processing cards available."
              description="Processing cards appear once video files are uploaded and assigned to cameras."
            />
          </div>
        ) : (
          queue.map((video, index) => (
            <motion.div key={video.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
              <ProcessingCard video={video} index={index} />
            </motion.div>
          ))
        )}
      </section>

      <section className="glass-panel overflow-hidden">
        <div className="panel-head">
          <h2 className="data-label">Results</h2>
        </div>
        <div className="p-4">
          {resultSummary ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              <Stat label="Total Vehicles Detected" value={resultSummary.totalVehiclesDetected} />
              <Stat label="Unique Number Plates" value={resultSummary.uniqueNumberPlates} />
              <Stat label="Duplicate Detections" value={resultSummary.duplicateDetections} />
              <Stat label="Blacklisted Vehicle Matches" value={resultSummary.blacklistedVehicleMatches} />
              <Stat label="Processing Time" value={resultSummary.processingTime} />
            </div>
          ) : (
            <EmptyState
              icon={UploadCloud}
              title="No results available yet."
              description="Processing results are rendered after the backend completes a recorded-video batch."
            />
          )}
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-lg border border-border bg-secondary/40 p-3">
      <p className="data-label">{label}</p>
      <p className="mt-2 font-mono text-xl font-semibold text-foreground">{value}</p>
    </div>
  );
}

export default RecordedVideoProcessingPage;
