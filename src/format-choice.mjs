import { outputForOriginalFile } from './output-policy.mjs'

export function resolveTargetOutput(formatMode, specifiedOutput, file) {
  return formatMode === 'original' ? outputForOriginalFile(file) : specifiedOutput
}

export function normalizeJpgBackground(eventOrValue) {
  const value = typeof eventOrValue === 'string' ? eventOrValue : eventOrValue?.target?.value
  return value || '#ffffff'
}
