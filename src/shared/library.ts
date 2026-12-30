import type { Segment } from './api'

export type TranscriptSource = 'meeting' | 'live' | 'file'
export type TranscriptLine = Pick<Segment, 'id' | 'at' | 'end' | 'text' | 'translation'>
export type TranscriptEntry = {
  id: string
  title: string
  createdAt: number
  source: TranscriptSource
  audioSeconds?: number
  lines: TranscriptLine[]
}
export type TranscriptSummary = Omit<TranscriptEntry, 'lines'> & { preview: string; lineCount: number }
export type LineEdit = Pick<TranscriptLine, 'text' | 'translation'>
export type MeetingStatus = { phase: 'recording' | 'saved' | 'error'; detail?: string }
