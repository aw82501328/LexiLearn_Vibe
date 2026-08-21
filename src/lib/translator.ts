// 翻译模块：把中文文本翻译成英文。
// 当前默认使用 Google 免费翻译端点（无需 API Key），
// 如需更高质量可在 translateText 内替换为 DeepL / OpenAI 等引擎。

export type LangCode = 'zh-CN' | 'en'

/**
 * 判断一段识别结果是否疑似「整句英文」内容（此时不参与翻译）。
 * 规则：句子以中文为主、仅夹杂少量英文单词（如「我想要做一份 PDF」）时不视为英文；
 * 仅当句子几乎全部由英文构成（去掉中文后，英文单词占比明显更高）时才视为英文。
 */
export function isLikelyEnglish(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed) return false

  // 中文单字字符（含标点不参与统计）
  const chineseChars = trimmed.match(/[\u4e00-\u9fff]/g)?.length ?? 0
  // 英文单词（含常见缩写）
  const englishWords = trimmed.match(/[a-zA-Z]+(?:'[a-zA-Z]+)?/g)?.length ?? 0

  // 有中文且有英文单词 → 中英混合，视为中文句子，需要翻译
  if (chineseChars > 0 && englishWords > 0) {
    return false
  }

  // 纯英文句子（或英文单词数量明显多于中文）→ 视为英文，不翻译
  return englishWords > 0 && chineseChars === 0
}

/**
 * 从混合识别结果中提取中文子句，丢弃纯英文子句。
 * 连续识别下，识别器可能把「英文句 + 中文句」合并成一个结果
 * （如 "Oh, I want to eat Apple有点热哎，我想去打球"），
 * 这里按中英文标点切分子句，只保留含中文的子句用于翻译。
 */
export function extractChineseClauses(text: string): string[] {
  const trimmed = text.trim()
  if (!trimmed) return []

  return trimmed
    .split(/[，。！？；、,.!?;:]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && /[\u4e00-\u9fff]/.test(s))
}

/**
 * 调用 Google 免费翻译端点，返回译文文本。
 * 返回格式为二维数组，第一层每个元素是一段译文 [译文, 原文, ...]。
 */
async function translateWithGoogle(text: string, from: LangCode, to: LangCode): Promise<string> {
  const url =
    'https://translate.googleapis.com/translate_a/single' +
    `?client=gtx&sl=${from}&tl=${to}&dt=t&q=${encodeURIComponent(text)}`

  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`翻译请求失败：HTTP ${response.status}`)
  }

  const data: unknown = await response.json()
  const segments = (data as unknown[])[0] as Array<[string, string]>
  if (!Array.isArray(segments)) {
    throw new Error('翻译结果格式异常')
  }

  return segments.map((seg) => seg[0]).join('')
}

/**
 * 中译英入口，默认 zh-CN -> en。
 */
export async function translateText(
  text: string,
  from: LangCode = 'zh-CN',
  to: LangCode = 'en',
): Promise<string> {
  const trimmed = text.trim()
  if (!trimmed) return ''
  return translateWithGoogle(trimmed, from, to)
}

/**
 * 把英文译文按标点拆分成朗读小段。
 * 好处：1) 避免过长的 utterance 被浏览器截断或 onend 不触发；
 *      2) 段落间可支持取消；3) 朗读节奏更自然。
 */
export function splitForSpeech(text: string): string[] {
  const trimmed = text.trim()
  if (!trimmed) return []

  // 按句子结束符和逗号/分号等拆分成小段，保留末尾标点，过滤空白
  const chunks =
    trimmed
      .match(/[^.!?;,:]+[.!?;,:]*/g)
      ?.map((s) => s.trim())
      .filter(Boolean) ?? []

  return chunks.length > 0 ? chunks : [trimmed]
}
