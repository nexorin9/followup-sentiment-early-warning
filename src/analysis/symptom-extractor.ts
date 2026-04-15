/**
 * 症状关键词提取器
 * 使用简单分词，从随访文本中提取症状关键词
 * 按系统分类：呼吸/消化/循环/神经/皮肤/疼痛/发热
 */

export type SymptomCategory =
  | 'respiratory'   // 呼吸系统
  | 'digestive'     // 消化系统
  | 'circulatory'   // 循环系统
  | 'neurological'   // 神经系统
  | 'skin'          // 皮肤
  | 'pain'          // 疼痛（泛化）
  | 'fever'         // 发热
  | 'other';        // 其他

export interface SymptomTag {
  word: string;           // 症状词
  category: SymptomCategory;  // 系统分类
  severity: 'mild' | 'moderate' | 'severe';  // 严重程度
  position?: string;     // 疼痛部位（如有）
}

export interface ExtractionResult {
  symptoms: SymptomTag[];
  originalText: string;
}

/**
 * 各系统症状词表
 */
const SYMPTOM_WORDS: Record<SymptomCategory, string[]> = {
  respiratory: [
    '咳嗽', '咳痰', '气促', '气短', '胸闷', '呼吸困难', '喘', '喘息',
    '憋气', '憋闷', '嗓子痒', '喉咙痒', '咽痒', '咽痛', '喉咙痛',
    '咳血', '痰中带血', '打喷嚏', '鼻塞', '流鼻涕', '鼻涕', '咽干',
  ],
  digestive: [
    '恶心', '呕吐', '腹泻', '便秘', '腹胀', '腹疼', '肚子疼', '胃疼',
    '胃痛', '腹痛', '食欲不振', '胃口不好', '不想吃', '消化不良',
    '腹泄', '拉肚子', '大便稀', '呕血', '便血', '黑便', '肛门坠胀',
    '嗳气', '反酸', '烧心', '腹鸣', '排气', '放屁',
  ],
  circulatory: [
    '心悸', '胸痛', '胸闷', '心慌', '心跳快', '心跳慢', '心律不齐',
    '血压高', '血压低', '头晕', '乏力', '疲劳', '疲倦', '累',
    '水肿', '浮肿', '下肢水肿', '脚肿', '手肿', '脸肿',
  ],
  neurological: [
    '头晕', '头痛', '头疼', '眩晕', '晕厥', '意识模糊', '嗜睡',
    '失眠', '睡眠不好', '睡不着', '说胡话', '抽搐', '发抖',
    '麻木', '发麻', '肢体麻木', '语言不清', '嘴角歪斜',
  ],
  skin: [
    '红肿', '肿胀', '肿', '发红', '红', '皮疹', '疹子', '疙瘩',
    '瘙痒', '痒', '脱皮', '水泡', '疱疹', '溃烂', '伤口不愈合',
    '感染', '化脓', '发炎', '炎症',
  ],
  pain: [
    '疼痛', '痛', '酸痛', '胀痛', '刺痛', '绞痛', '剧痛', '隐痛',
    '不适', '难受', '难过', '不舒服', '压痛', '跳痛', '灼痛',
  ],
  fever: [
    '发热', '发烧', '体温升高', '高热', '低热', '反复发热', '不退烧',
    '体温高', '热', '发烫',
  ],
  other: [
    '出汗', '盗汗', '冷汗', '口干', '眼干', '尿频', '尿急', '尿痛',
    '血尿', '尿少', '体重下降', '消瘦', '食欲减退', '乏力', '疲劳',
  ],
};

/**
 * 严重程度修饰词
 */
const SEVERITY_MODIFIERS: Record<string, 'mild' | 'moderate' | 'severe'> = {
  // 轻微
  '轻微': 'mild', '略': 'mild', '稍微': 'mild', '有点': 'mild',
  '一点': 'mild', '稍有': 'mild', '少许': 'mild', '偶发': 'mild',
  '偶尔': 'mild', '轻度': 'mild',
  // 中等
  '比较': 'moderate', '相当': 'moderate', '明显': 'moderate',
  '持续': 'moderate', '经常': 'moderate', '常常': 'moderate',
  '中度': 'moderate', '较': 'moderate',
  // 严重
  '非常': 'severe', '特别': 'severe', '十分': 'severe', '极其': 'severe',
  '剧烈': 'severe', '严重': 'severe', '高': 'severe', '反复': 'severe',
  '持续不断': 'severe',
};

/**
 * 疼痛部位提取模式
 */
const PAIN_POSITION_PATTERNS = [
  /([上下左右前后])*(?:侧|部|区|处)?([胸腹头颈腰腿脚手肩背胳膊腕膝关节])/g,
  /(?:在|于|位于)([上下左右前后])*(?:侧|部|区|处)?([胸腹头颈腰腿脚手肩背胳膊腕膝关节])/g,
  /([胸腹头颈腰腿脚手肩背胳膊腕膝关节])(?:部|处|区域)?疼痛/g,
];

/**
 * 中文文本分词
 */
/**
 * 简单中文分词（基于字符和常见模式）
 */
export function segmentText(text: string): string[] {
  // 移除空白符，按常见标点分割
  const tokens: string[] = [];
  const regex = /[\s,，。、；;:！!？?]+/;
  const parts = text.split(regex);

  for (const part of parts) {
    if (!part.trim()) continue;

    // 尝试将连续中文字符两两/三三分词
    // 但为了简单起见，我们直接使用原始分词结果
    // 症状词大多是2-4个字，不需要再细分
    tokens.push(part.trim());
  }

  return tokens.filter((t) => t.length > 0);
}

/**
 * 从分词结果匹配症状词表
 */
function matchSymptomWords(tokens: string[]): string[] {
  const matched: string[] = [];
  const textForContext = tokens.join('');

  for (const [category, words] of Object.entries(SYMPTOM_WORDS)) {
    for (const word of words) {
      // 精确匹配或作为子串匹配
      if (tokens.includes(word) || textForContext.includes(word)) {
        matched.push(word);
      }
    }
  }

  return [...new Set(matched)];
}

/**
 * 分类症状到系统
 */
export function classifyCategory(word: string): SymptomCategory {
  for (const [category, words] of Object.entries(SYMPTOM_WORDS)) {
    if (words.includes(word)) {
      return category as SymptomCategory;
    }
  }
  return 'other';
}

/**
 * 从文本中提取疼痛部位
 */
function extractPainPosition(text: string, painWord: string): string | undefined {
  // 找到疼痛词在文本中的位置
  const painIndex = text.indexOf(painWord);
  if (painIndex === -1) return undefined;

  // 提取疼痛词前后各10个字符的上下文
  const start = Math.max(0, painIndex - 10);
  const end = Math.min(text.length, painIndex + painWord.length + 10);
  const context = text.substring(start, end);

  // 尝试匹配疼痛部位模式
  for (const pattern of PAIN_POSITION_PATTERNS) {
    const match = context.match(pattern);
    if (match) {
      return match[0];
    }
  }

  // 尝试在更广范围内查找部位词
  const bodyParts = ['胸', '腹', '头', '颈', '腰', '腿', '脚', '手', '肩', '背', '胳膊', '腕', '膝', '关节', '肋'];
  for (const part of bodyParts) {
    if (context.includes(part)) {
      return part;
    }
  }

  return undefined;
}

/**
 * 估算严重程度
 */
export function estimateSeverity(text: string, word: string): 'mild' | 'moderate' | 'severe' {
  // 查找修饰词
  let severity: 'mild' | 'moderate' | 'severe' = 'moderate';  // 默认中等

  // 找词前面最近的修饰词
  const wordIndex = text.indexOf(word);
  const beforeText = text.substring(Math.max(0, wordIndex - 8), wordIndex);

  for (const [modifier, level] of Object.entries(SEVERITY_MODIFIERS)) {
    if (beforeText.includes(modifier)) {
      // 选择最强的修饰词
      const levels: Record<string, number> = { mild: 1, moderate: 2, severe: 3 };
      if (levels[level] > levels[severity]) {
        severity = level;
      }
    }
  }

  // 根据症状本身判断默认严重程度
  const severeSymptoms = ['剧痛', '高热', '呼吸困难', '意识模糊', '晕厥', '抽搐', '心律不齐'];
  const mildSymptoms = ['轻微', '偶发', '少许', '一点'];

  if (severeSymptoms.includes(word)) {
    severity = 'severe';
  } else if (mildSymptoms.includes(word)) {
    severity = 'mild';
  }

  // 根据共现词判断
  if (text.includes('持续') || text.includes('反复') || text.includes('不断')) {
    severity = severity === 'mild' ? 'moderate' : severity;
  }

  return severity;
}

/**
 * 从文本中提取所有症状标签
 */
export function extractSymptomTags(text: string): SymptomTag[] {
  const tokens = segmentText(text);
  const matchedWords = matchSymptomWords(tokens);
  const tags: SymptomTag[] = [];

  for (const word of matchedWords) {
    const category = classifyCategory(word);
    const severity = estimateSeverity(text, word);
    const position = category === 'pain' ? extractPainPosition(text, word) : undefined;

    tags.push({
      word,
      category,
      severity,
      position,
    });
  }

  // 去重（同一症状词只保留一个，取最严重的severity）
  const uniqueTags = new Map<string, SymptomTag>();
  for (const tag of tags) {
    const existing = uniqueTags.get(tag.word);
    if (!existing) {
      uniqueTags.set(tag.word, tag);
    } else {
      // 如果新的更严重，替换
      const levels: Record<string, number> = { mild: 1, moderate: 2, severe: 3 };
      if (levels[tag.severity] > levels[existing.severity]) {
        uniqueTags.set(tag.word, tag);
      }
    }
  }

  return Array.from(uniqueTags.values());
}

/**
 * 统一提取入口
 */
export function extractSymptoms(text: string): ExtractionResult {
  return {
    symptoms: extractSymptomTags(text),
    originalText: text,
  };
}

/**
 * 批量提取
 */
export function extractBatch(texts: string[]): ExtractionResult[] {
  return texts.map((text) => extractSymptoms(text));
}

/**
 * 按系统分组症状
 */
export function groupByCategory(tags: SymptomTag[]): Record<SymptomCategory, SymptomTag[]> {
  const groups: Record<SymptomCategory, SymptomTag[]> = {
    respiratory: [],
    digestive: [],
    circulatory: [],
    neurological: [],
    skin: [],
    pain: [],
    fever: [],
    other: [],
  };

  for (const tag of tags) {
    groups[tag.category].push(tag);
  }

  return groups;
}

/**
 * 获取症状严重程度统计
 */
export function getSeverityStats(tags: SymptomTag[]): Record<'mild' | 'moderate' | 'severe', number> {
  return {
    mild: tags.filter((t) => t.severity === 'mild').length,
    moderate: tags.filter((t) => t.severity === 'moderate').length,
    severe: tags.filter((t) => t.severity === 'severe').length,
  };
}
