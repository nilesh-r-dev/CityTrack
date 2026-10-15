import { createFileRoute } from '@tanstack/react-router'
import RecordedVideoProcessingPage from '@/pages/RecordedVideoProcessing'

export const Route = createFileRoute('/recorded-video-processing')({
  component: RecordedVideoProcessingPage,
})

