import type { CheckpointApi } from '../shared/types'

declare global {
  interface Window {
    checkpoint: CheckpointApi
  }
}
export {}
