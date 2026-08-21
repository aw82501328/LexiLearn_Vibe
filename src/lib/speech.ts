// 语音合成（TTS）模块：负责把英文文本朗读出来。

export interface SpeakOptions {
  /** 目标语言，默认英式/美式 */
  lang?: string
  /** 语速 0.1 ~ 10，默认 1 */
  rate?: number
  /** 音调 0 ~ 2，默认 1 */
  pitch?: number
  /** 指定音色（SpeechSynthesisVoice 对象） */
  voice?: SpeechSynthesisVoice | null
}

/**
 * 获取当前可用的英文音色列表。
 * 注意：浏览器加载音色是异步的，需在 voiceschanged 事件后再次调用。
 */
export function getEnglishVoices(): SpeechSynthesisVoice[] {
  const all = window.speechSynthesis.getVoices()
  return all.filter((v) => v.lang.toLowerCase().startsWith('en'))
}

/**
 * 在音色列表中挑选一个英文音色，优先美式（en-US），其次英式（en-GB）。
 */
export function pickEnglishVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null
  return (
    voices.find((v) => v.lang.toLowerCase().startsWith('en-us')) ??
    voices.find((v) => v.lang.toLowerCase().startsWith('en-gb')) ??
    voices[0]
  )
}

/**
 * 朗读一段英文文本。
 * @returns 返回创建的 utterance，便于外部在需要时取消朗读。
 */
export function speakEnglish(text: string, options: SpeakOptions = {}): SpeechSynthesisUtterance {
  const { lang = 'en-US', rate = 1, pitch = 1, voice = null } = options

  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = lang
  utterance.rate = rate
  utterance.pitch = pitch
  if (voice) {
    utterance.voice = voice
  }

  window.speechSynthesis.speak(utterance)
  return utterance
}

/** 停止当前正在进行的朗读。 */
export function stopSpeaking(): void {
  window.speechSynthesis.cancel()
}

/**
 * 朗读一段英文文本，并在朗读结束（或出错）时 resolve，
 * 便于上层串行处理「翻译 → 朗读 → 下一句」的流程。
 */
export function speakEnglishAsync(text: string, options: SpeakOptions = {}): Promise<void> {
  return new Promise((resolve) => {
    const utterance = speakEnglish(text, options)
    utterance.onend = () => resolve()
    utterance.onerror = () => resolve()
  })
}

/**
 * 把英文译文按小段依次朗读，前一段读完立即开始下一段。
 * 相比整段朗读，能避免超长文本导致的截断，并让朗读节奏更自然。
 */
export async function speakChunksAsync(chunks: string[], options: SpeakOptions = {}): Promise<void> {
  for (const chunk of chunks) {
    const trimmed = chunk.trim()
    if (!trimmed) continue
    await speakEnglishAsync(trimmed, options)
  }
}
