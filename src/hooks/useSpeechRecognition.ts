// 中文语音识别（STT）Hook：基于 Web Speech API 的 SpeechRecognition。
// 采用连续模式（continuous=true）让识别器持续运行，避免「停止→重启」的
// 间隙漏句；同时用「已处理结果索引」去重，防止 Chrome 在连续模式下
// 重复抛出同一个 final 结果导致重复翻译。

import { useCallback, useEffect, useRef, useState } from 'react'

export interface UseSpeechRecognitionOptions {
  /** 识别语言，默认中文 */
  lang?: string
  /** 是否返回中间结果 */
  interimResults?: boolean
  /** 识别到一句完整的话时触发（每句只触发一次） */
  onFinalResult?: (text: string) => void
  /** 识别到中间结果时触发（边说边显示） */
  onInterimResult?: (text: string) => void
  /** 出错时触发 */
  onError?: (message: string) => void
}

export function useSpeechRecognition(options: UseSpeechRecognitionOptions = {}) {
  const { lang = 'zh-CN', interimResults = true, onFinalResult, onInterimResult, onError } =
    options

  const [isSupported] = useState<boolean>(() => {
    return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)
  })
  const [isListening, setIsListening] = useState(false)
  const [interimTranscript, setInterimTranscript] = useState('')

  const recognitionRef = useRef<SpeechRecognition | null>(null)
  // 记录用户期望的聆听状态：start() 置真，stop() 置假
  const shouldListenRef = useRef(false)
  // 当前识别会话中已处理的 final 结果索引，防止连续模式下重复回调
  const processedFinalIndexesRef = useRef<Set<number>>(new Set())
  // 跨会话兜底去重：识别器重启后若重抛相同文本，短时间内跳过
  const lastFinalRef = useRef<{ text: string; at: number }>({ text: '', at: 0 })

  // 用 ref 保存回调，避免识别器事件里捕获到过期的闭包
  const onFinalResultRef = useRef(onFinalResult)
  const onInterimResultRef = useRef(onInterimResult)
  const onErrorRef = useRef(onError)
  useEffect(() => {
    onFinalResultRef.current = onFinalResult
    onInterimResultRef.current = onInterimResult
    onErrorRef.current = onError
  })

  // 挂载时创建识别器并绑定事件
  useEffect(() => {
    const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognitionCtor) return

    const recognition = new SpeechRecognitionCtor()
    recognition.lang = lang
    // 连续模式：持续监听，多句之间不停顿，避免漏句
    recognition.continuous = true
    recognition.interimResults = interimResults

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let interim = ''
      let finalText = ''
      const processed = processedFinalIndexesRef.current

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        const transcript = result[0].transcript.trim()
        if (result.isFinal) {
          // 索引去重：只处理本会话内尚未处理的 final 结果
          if (!processed.has(i)) {
            processed.add(i)
            finalText = transcript
          }
        } else {
          interim += transcript
        }
      }

      // interim 只保留「当前尚未说完」的片段；final 出现后对应 interim 已消费
      setInterimTranscript(interim)
      onInterimResultRef.current?.(interim)

      if (finalText) {
        const now = Date.now()
        const last = lastFinalRef.current
        // 跨会话兜底去重：重启后短时间内重抛相同文本则跳过
        if (finalText === last.text && now - last.at < 600) {
          return
        }
        lastFinalRef.current = { text: finalText, at: now }

        onFinalResultRef.current?.(finalText)
      }
    }

    recognition.onend = () => {
      // 连续模式在静音后仍会触发 onend，需要重启以继续监听；
      // 重启后是新的识别会话，结果索引会重置，需清空已处理索引
      if (shouldListenRef.current) {
        processedFinalIndexesRef.current.clear()
        try {
          recognition.start()
        } catch {
          // 识别器尚未完全停止时立即 start 会报错，稍后重试
          setTimeout(() => {
            if (shouldListenRef.current) {
              processedFinalIndexesRef.current.clear()
              try {
                recognition.start()
              } catch {
                /* 忽略重复启动错误 */
              }
            }
          }, 200)
        }
      } else {
        setIsListening(false)
      }
    }

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      const err = event.error
      if (err === 'not-allowed' || err === 'service-not-allowed') {
        // 权限被拒绝：无法自动恢复，需要用户手动授权
        onErrorRef.current?.('麦克风权限被拒绝，请在浏览器设置中允许访问麦克风')
      } else if (err === 'language-not-supported') {
        // 识别语言不支持：当前设备缺少对应语言包
        onErrorRef.current?.('当前浏览器不支持中文语音识别，请使用最新版 Chrome 或 Edge')
      } else {
        // aborted / no-speech / network / audio-capture 等均为连续模式下的
        // 偶发且可自动恢复的错误，交由 onend 自动重启，无需提示
      }
    }

    recognitionRef.current = recognition

    return () => {
      shouldListenRef.current = false
      recognition.onresult = null
      recognition.onend = null
      recognition.onerror = null
      recognition.abort()
    }
  }, [lang, interimResults])

  /** 开始聆听 */
  const start = useCallback(() => {
    const recognition = recognitionRef.current
    if (!recognition) return
    shouldListenRef.current = true
    setIsListening(true)
    setInterimTranscript('')
    // 新会话开始，清空索引去重记录
    processedFinalIndexesRef.current.clear()
    try {
      recognition.start()
    } catch {
      // 已在运行中时忽略
    }
  }, [])

  /** 停止聆听 */
  const stop = useCallback(() => {
    shouldListenRef.current = false
    setIsListening(false)
    try {
      recognitionRef.current?.stop()
    } catch {
      /* 忽略 */
    }
  }, [])

  return { isSupported, isListening, interimTranscript, start, stop }
}
