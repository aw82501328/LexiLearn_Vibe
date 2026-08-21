import { useCallback, useEffect, useRef, useState } from 'react'
import { useSpeechRecognition } from './hooks/useSpeechRecognition'
import { translateText, extractChineseClauses, splitForSpeech } from './lib/translator'
import {
  getEnglishVoices,
  pickEnglishVoice,
  speakChunksAsync,
  stopSpeaking,
} from './lib/speech'
import './App.css'

/** 一条中英对照的历史记录 */
interface HistoryItem {
  id: number
  zh: string
  en: string
}

/** 当前所处阶段 */
type Phase = 'idle' | 'listening' | 'translating' | 'speaking'

const PHASE_LABEL: Record<Phase, string> = {
  idle: '点击按钮开始',
  listening: '正在聆听…请说中文',
  translating: '翻译中…',
  speaking: '朗读英文中…',
}

function App() {
  const [phase, setPhase] = useState<Phase>('idle')
  const [currentZh, setCurrentZh] = useState('')
  const [currentEn, setCurrentEn] = useState('')
  const [history, setHistory] = useState<HistoryItem[]>([])
  const [error, setError] = useState('')

  // 语速与音色
  const [rate, setRate] = useState(1)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [voiceURI, setVoiceURI] = useState<string>('')

  // 用 ref 保存朗读所需的最新参数，避免异步队列捕获过期值
  const rateRef = useRef(rate)
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null)
  useEffect(() => {
    rateRef.current = rate
  }, [rate])
  useEffect(() => {
    voiceRef.current = voices.find((v) => v.voiceURI === voiceURI) ?? null
  }, [voices, voiceURI])

  // 记录用户期望的聆听状态，用于朗读结束后决定是否继续聆听
  const listeningRef = useRef(false)

  // 待处理句子队列，串行执行「翻译 → 分段朗读」
  const queueRef = useRef<string[]>([])
  const processingRef = useRef(false)

  // 加载英文音色
  useEffect(() => {
    const loadVoices = () => {
      const english = getEnglishVoices()
      setVoices(english)
      setVoiceURI((prev) => prev || pickEnglishVoice(english)?.voiceURI || '')
    }
    loadVoices()
    window.speechSynthesis.onvoiceschanged = loadVoices
    return () => {
      window.speechSynthesis.onvoiceschanged = null
    }
  }, [])

  // 串行处理队列：逐句翻译，并分段朗读
  const drainQueue = useCallback(async () => {
    if (processingRef.current) return
    processingRef.current = true

    while (queueRef.current.length > 0) {
      const zh = queueRef.current.shift()!
      setCurrentZh(zh)
      setError('')
      setPhase('translating')

      let en = ''
      try {
        en = await translateText(zh)
      } catch (e) {
        setError(e instanceof Error ? `翻译失败：${e.message}` : '翻译失败，请稍后重试')
        continue
      }

      setCurrentEn(en)
      setHistory((prev) => [...prev, { id: Date.now(), zh, en }])
      setPhase('speaking')

      // 译文按标点分段依次朗读，前一段读完立即开始下一段
      const chunks = splitForSpeech(en)
      await speakChunksAsync(chunks, {
        rate: rateRef.current,
        voice: voiceRef.current,
      })
    }

    processingRef.current = false
    // 队列清空后，识别器仍在后台持续监听，阶段回到聆听态
    setPhase(listeningRef.current ? 'listening' : 'idle')
  }, [])

  // 识别到一句完整内容时，从混合文本中提取中文子句入队翻译。
  // 纯英文子句被丢弃（不翻译、不朗读、不记录），中文子句逐个翻译。
  const handleFinalResult = useCallback(
    (text: string) => {
      if (!text) return
      const clauses = extractChineseClauses(text)
      for (const clause of clauses) {
        queueRef.current.push(clause)
      }
      if (clauses.length > 0) {
        void drainQueue()
      }
    },
    [drainQueue],
  )

  const { isSupported, isListening, interimTranscript, start, stop } = useSpeechRecognition({
    onFinalResult: handleFinalResult,
    onError: (message) => setError(message),
  })

  const handleToggle = () => {
    if (isListening) {
      listeningRef.current = false
      stopSpeaking()
      stop()
      // 清空待处理队列，避免停止后残留句子继续朗读
      queueRef.current = []
      setPhase('idle')
      setCurrentZh('')
      setCurrentEn('')
    } else {
      listeningRef.current = true
      setError('')
      start()
      setPhase('listening')
    }
  }

  return (
    <div className="app">
      <header className="header">
        <h1>LexiLearn</h1>
        <p className="subtitle">说中文 · 听英文</p>
      </header>

      {!isSupported && (
        <div className="banner">
          当前浏览器不支持语音识别，请使用最新版 Chrome 或 Edge 打开。
        </div>
      )}

      <main className="main">
        <section className="stage">
          <button
            className={`record-btn ${isListening ? 'active' : 'breathe'}`}
            onClick={handleToggle}
            disabled={!isSupported}
            aria-label={isListening ? '停止' : '开始说话'}
          >
            <span className="mic">🎙</span>
          </button>

          <div className="phase">{PHASE_LABEL[phase]}</div>

          {error && <div className="error">{error}</div>}

          {(currentZh || currentEn) && (
            <div className="current-card">
              <div className="current-zh">{currentZh || '…'}</div>
              <div className="current-en">{currentEn || '…'}</div>
            </div>
          )}

          {isListening && interimTranscript && (
            <div className="interim">（{interimTranscript}）</div>
          )}
        </section>

        <section className="controls">
          <div className="control-row">
            <label htmlFor="rate">语速 {rate.toFixed(1)}x</label>
            <input
              id="rate"
              type="range"
              min="0.5"
              max="1.5"
              step="0.1"
              value={rate}
              onChange={(e) => setRate(Number(e.target.value))}
            />
          </div>

          <div className="control-row">
            <label htmlFor="voice">英文音色</label>
            <select
              id="voice"
              value={voiceURI}
              onChange={(e) => setVoiceURI(e.target.value)}
            >
              {voices.length === 0 && <option value="">加载中…</option>}
              {voices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name.replace(/[（(].*?[)）]/g, '').trim()}
                </option>
              ))}
            </select>
          </div>
        </section>

        <section className="history">
          <h2>对话记录</h2>
          {history.length === 0 ? (
            <p className="history-empty">识别与翻译的结果会显示在这里</p>
          ) : (
            <ul>
              {[...history].reverse().map((item) => (
                <li key={item.id} className="history-item">
                  <div className="history-zh">{item.zh}</div>
                  <div className="history-en">{item.en}</div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  )
}

export default App
