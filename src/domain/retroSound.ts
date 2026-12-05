const preference = 'om.retroSound'
export function retroSoundEnabled() {
  return localStorage.getItem(preference) === '1'
}
export function setRetroSound(enabled: boolean) {
  localStorage.setItem(preference, enabled ? '1' : '0')
}
let audio: AudioContext | undefined
export function playRetroSound(sound: 'key' | 'saved') {
  if (!retroSoundEnabled() || matchMedia('(prefers-reduced-motion: reduce)').matches || !window.AudioContext)
    return
  // Resume on the initiating key press so a later successful database write can chime.
  try {
    audio ??= new AudioContext()
    const ctx = audio
    if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    const tone = (delay: number, hz: number, endHz: number, length: number, volume: number) => {
      const start = ctx.currentTime + delay
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = sound === 'saved' ? 'triangle' : 'square'
      osc.frequency.setValueAtTime(hz, start)
      osc.frequency.exponentialRampToValueAtTime(endHz, start + length)
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(volume, start + 0.003)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
      osc.connect(gain).connect(ctx.destination)
      osc.onended = () => {
        osc.disconnect()
        gain.disconnect()
      }
      osc.start(start)
      osc.stop(start + length)
    }
    if (sound === 'key') tone(0, 330, 95, 0.024, 0.018)
    else {
      tone(0, 523, 523, 0.075, 0.052)
      tone(0.086, 698, 698, 0.105, 0.044)
    }
  } catch {
    // Sound is optional on devices without an available audio output.
  }
}
