/**
 * 基于规则的情感分类器
 * 无需 LLM API，基于情感词典和否定词检测判断随访记录的情感倾向
 */

export type SentimentLabel = 'positive' | 'negative' | 'neutral';

export interface SentimentResult {
  label: SentimentLabel;      // 情感标签
  score: number;             // 情感强度评分 (-1 到 +1)
  keywords: string[];         // 提取到的情感关键词
}

/**
 * 正向情感词典
 */
const POSITIVE_WORDS = [
  // 恢复相关
  '好转', '恢复', '恢复良好', '恢复不错', '明显好转', '逐渐恢复',
  '挺好', '很好', '非常好', '不错', '佳', '恢复中',
  // 不适消失
  '无不适', '无症状', '没有不适', '无明显不适', '无特殊不适',
  '疼痛消失', '疼痛减轻', '痛感消失', '不适缓解',
  // 正常描述
  '正常', '很正常', '一切正常', '情况良好', '状态良好', '精神良好',
  '饮食正常', '睡眠良好', '大小便正常', '活动正常',
  // 积极词汇
  '满意', '感谢', '谢谢', '配合', '稳定', '平稳',
  '已出院', '出院休养', '在家休养', '情况稳定',
];

/**
 * 负向情感词典
 */
const NEGATIVE_WORDS = [
  // 疼痛相关
  '疼痛', '痛', '酸痛', '胀痛', '刺痛', '绞痛', '剧痛', '隐痛',
  '不适', '难受', '难过', '不舒服',
  // 加重相关
  '加重', '恶化', '加剧', '更痛', '更难受', '更不舒服',
  '未见好转', '无明显好转', '效果不佳', '欠佳',
  // 发热相关
  '发热', '发烧', '体温升高', '高热', '低热', '反复发热',
  // 红肿相关
  '红肿', '肿胀', '肿', '发红', '红', '水肿', '浮肿',
  // 感染相关
  '感染', '发炎', '炎症', '化脓',
  // 消化道症状
  '恶心', '呕吐', '腹泻', '便秘', '腹胀', '腹疼', '肚子疼',
  // 呼吸道症状
  '咳嗽', '咳痰', '气促', '气短', '胸闷', '呼吸困难',
  // 神经症状
  '头晕', '头痛', '头疼', '眩晕', '乏力', '疲倦',
  // 出血/伤口相关
  '出血', '渗血', '血', '伤口', '创口',
  // 其他负向
  '异常', '问题', '困难', '担忧', '担心', '焦虑', '不安',
  '失眠', '食欲不振', '胃口不好', '不想吃',
];

/**
 * 否定词列表
 */
const NEGATION_WORDS = ['不', '没', '未', '无', '非', '别', '莫', '勿', '休'];

/**
 * 双重否定强化词（"不无"、"未尝没有"等，实际是肯定）
 */
const DOUBLE_NEGATION_PATTERNS = [
  '不无', '未尝没有', '不是没有', '并非没有', '并非不',
];

/**
 * 程度副词（增强或减弱情感强度）
 */
const INTENSIFIERS: Array<{ word: string; factor: number }> = [
  { word: '非常', factor: 1.5 },
  { word: '特别', factor: 1.5 },
  { word: '十分', factor: 1.5 },
  { word: '极其', factor: 1.5 },
  { word: '相当', factor: 1.3 },
  { word: '很', factor: 1.2 },
  { word: '比较', factor: 1.1 },
  { word: '略', factor: 0.8 },
  { word: '稍微', factor: 0.8 },
  { word: '有点', factor: 0.8 },
  { word: '一点', factor: 0.7 },
  { word: '轻微', factor: 0.7 },
  { word: '稍有', factor: 0.7 },
];

/**
 * 检查文本中是否包含否定词
 */
export function hasNegation(text: string): boolean {
  return NEGATION_WORDS.some(word => text.includes(word));
}

/**
 * 检查是否是双重否定（实际是肯定）
 */
function isDoubleNegation(text: string): boolean {
  return DOUBLE_NEGATION_PATTERNS.some(pattern => text.includes(pattern));
}

/**
 * 获取程度因子
 */
function getIntensifierFactor(text: string, wordIdx: number): number {
  const beforeText = text.substring(Math.max(0, wordIdx - 5), wordIdx);
  let factor = 1.0;

  for (const { word, factor: f } of INTENSIFIERS) {
    if (beforeText.includes(word)) {
      factor = f;
      break;
    }
  }

  return factor;
}

/**
 * 分类情感倾向
 */
export function classifySentiment(text: string): SentimentResult {
  const normalizedText = text.toLowerCase();
  const keywords: string[] = [];

  // 检查双重否定（转为肯定）
  const isDoubleNeg = isDoubleNegation(text);

  // 统计正向词和负向词
  let positiveCount = 0;
  let negativeCount = 0;

  for (const word of POSITIVE_WORDS) {
    if (normalizedText.includes(word)) {
      keywords.push(word);
      positiveCount++;
    }
  }

  for (const word of NEGATIVE_WORDS) {
    if (normalizedText.includes(word)) {
      keywords.push(word);
      negativeCount++;
    }
  }

  // 去重
  const uniqueKeywords = [...new Set(keywords)];

  // 判断情感标签
  let label: SentimentLabel;
  let score: number;

  if (positiveCount === 0 && negativeCount === 0) {
    label = 'neutral';
    score = 0;
  } else if (negativeCount > positiveCount) {
    label = 'negative';
    // 基础分数 = 负向词占比
    score = -(negativeCount / (positiveCount + negativeCount));

    // 如果有否定词，反转情感
    if (hasNegation(text) && !isDoubleNeg) {
      score = -score * 0.7; // 否定只能部分反转
    }
  } else if (positiveCount > negativeCount) {
    label = 'positive';
    score = positiveCount / (positiveCount + negativeCount);

    // 如果有否定词，反转情感
    if (hasNegation(text) && !isDoubleNeg) {
      score = -score * 0.7;
    }
  } else {
    // 正负数量相等
    label = 'neutral';
    score = 0;
  }

  // 应用程度因子
  let maxIntensityFactor = 1.0;
  for (let i = 0; i < text.length; i++) {
    const factor = getIntensifierFactor(text, i);
    if (factor > maxIntensityFactor) {
      maxIntensityFactor = factor;
    }
  }
  score = Math.max(-1, Math.min(1, score * maxIntensityFactor));

  return {
    label,
    score: Math.round(score * 100) / 100,
    keywords: uniqueKeywords,
  };
}

/**
 * 评分情感强度（-1 到 +1）
 */
export function scoreSentiment(text: string): number {
  const result = classifySentiment(text);
  return result.score;
}

/**
 * 提取情感关键词
 */
export function extractSentimentKeywords(text: string): string[] {
  const result = classifySentiment(text);
  return result.keywords;
}

/**
 * 批量处理多条文本
 */
export function classifyBatch(texts: string[]): SentimentResult[] {
  return texts.map(text => classifySentiment(text));
}
