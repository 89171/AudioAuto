import worklet from './pcm-worklet.js?url&no-inline'
import type { API } from '../shared/api'
import type { Settings } from '../shared/config'

export class Capture {
  private stream?: MediaStream
  private context?: AudioContext
  private generation = 0
  private pending = false

  dispose() {
    this.generation++
    for (const track of this.stream?.getTracks() ?? []) track.stop()
    this.stream = undefined
    void this.context?.close().catch(() => undefined)
    this.context = undefined
  }

  async start(api: API, settings: Settings, recordMeeting = false) {
    if (this.pending || this.stream) return
    this.pending = true
    const generation = ++this.generation
    try {
      if (!await api.preparing(recordMeeting) || this.generation !== generation) return
      if (settings.audioSource === 'system' && !navigator.mediaDevices.getDisplayMedia) {
        throw new Error('系统音频采集不可用，请在语音识别设置中选择一个输入设备。')
      }
      const stream = settings.audioSource === 'system'
        ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true, systemAudio: 'include' } as DisplayMediaStreamOptions)
        : await navigator.mediaDevices.getUserMedia({
          audio: {
            deviceId: settings.inputDevice ? { exact: settings.inputDevice } : undefined,
            echoCancellation: false, autoGainControl: false, noiseSuppression: false
          }
        })
      if (this.generation !== generation) {
        for (const track of stream.getTracks()) track.stop()
        return
      }
      this.stream = stream
      for (const video of stream.getVideoTracks()) video.stop()
      const [track] = stream.getAudioTracks()
      if (!track || track.readyState === 'ended') {
        this.dispose()
        const message = settings.audioSource === 'system'
          ? '未收到系统音频。请允许系统音频录制，并在共享选择器中开启音频。'
          : '未收到输入设备的声音。请检查录音权限和所选设备。'
        await api.captureFailed(message, track ? 'inactive-track' : 'missing-track')
        return
      }
      track.addEventListener('ended', () => {
        if (this.generation !== generation) return
        this.dispose()
        void api.captureFailed('音频采集已断开。请检查录制权限和所选声音来源。')
      }, { once: true })
      const context = new AudioContext()
      this.context = context
      await context.audioWorklet.addModule(worklet)
      if (this.generation !== generation) return
      const node = new AudioWorkletNode(context, 'autotext-pcm')
      const mute = context.createGain()
      mute.gain.value = 0
      context.createMediaStreamSource(new MediaStream([track])).connect(node).connect(mute).connect(context.destination)
      await context.resume()
      if (this.generation !== generation) return
      const result = await api.captureReady()
      if (this.generation !== generation) return
      if (!result.ok) { this.dispose(); return }
      node.port.onmessage = (event: MessageEvent<{ pcm: ArrayBuffer; level: number }>) => {
        if (this.generation === generation) api.audio(event.data.pcm, event.data.level)
      }
    } catch (error) {
      if (this.generation !== generation) return
      this.dispose()
      const messages: Record<string, string> = {
        NotAllowedError: '音频录制未获授权或已取消。请检查系统录制权限，再重新开始。',
        AbortError: '音频采集已取消。请重新开始。',
        NotReadableError: '无法读取声音。请检查录制权限或所选设备。',
        NotFoundError: '找不到可用的音频设备，请重新选择输入设备。',
        OverconstrainedError: '所选输入设备不可用，请在语音识别设置中重新选择。'
      }
      const message = error instanceof DOMException && messages[error.name]
        || (error instanceof Error ? error.message : '无法开始音频采集。')
      await api.captureFailed(message, error instanceof DOMException && error.name === 'NotAllowedError' ? 'permission' : undefined)
    } finally {
      this.pending = false
    }
  }
}
