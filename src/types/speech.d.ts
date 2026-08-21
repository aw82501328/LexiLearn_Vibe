// Web Speech API 的类型补充。
// 说明：TypeScript 7 内置的 lib.dom.d.ts 缺少 SpeechRecognition 接口
// （SpeechRecognitionEvent / SpeechRecognitionErrorEvent 等均已存在），
// 且部分浏览器把构造函数暴露为 window.webkitSpeechRecognition，这里一并补齐。

interface SpeechRecognition extends EventTarget {
  /** 识别语言，如 'zh-CN'、'en-US' */
  lang: string
  /** 是否连续识别 */
  continuous: boolean
  /** 是否返回中间结果 */
  interimResults: boolean
  /** 每个结果返回的最大候选数量 */
  maxAlternatives: number

  onaudiostart: ((this: SpeechRecognition, ev: Event) => unknown) | null
  onsoundstart: ((this: SpeechRecognition, ev: Event) => unknown) | null
  onspeechstart: ((this: SpeechRecognition, ev: Event) => unknown) | null
  onspeechend: ((this: SpeechRecognition, ev: Event) => unknown) | null
  onsoundend: ((this: SpeechRecognition, ev: Event) => unknown) | null
  onaudioend: ((this: SpeechRecognition, ev: Event) => unknown) | null
  onresult:
    | ((this: SpeechRecognition, ev: SpeechRecognitionEvent) => unknown)
    | null
  onnomatch:
    | ((this: SpeechRecognition, ev: SpeechRecognitionEvent) => unknown)
    | null
  onerror:
    | ((this: SpeechRecognition, ev: SpeechRecognitionErrorEvent) => unknown)
    | null
  onstart: ((this: SpeechRecognition, ev: Event) => unknown) | null
  onend: ((this: SpeechRecognition, ev: Event) => unknown) | null

  /** 开始识别 */
  start(): void
  /** 停止识别，仍会返回已识别到的最终结果 */
  stop(): void
  /** 立即终止识别，不返回结果 */
  abort(): void
}

interface SpeechRecognitionConstructor {
  new (): SpeechRecognition
}

interface Window {
  SpeechRecognition?: SpeechRecognitionConstructor
  webkitSpeechRecognition?: SpeechRecognitionConstructor
}
