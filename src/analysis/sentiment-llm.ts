/**
 * LLM 增强版情感分类器
 * 支持配置 ANTHROPIC_API_KEY，fallback 到规则版
 */

import { classifySentiment, SentimentResult } from './sentiment-classifier.js';
import { warn } from '../utils/logger.js';

/**
 * LLM 分类器接口
 */
export interface LLMClassifier {
  classify(text: string): Promise<SentimentResult>;
}

/**
 * Anthropic API 响应结构（简化版）
 */
interface AnthropicMessage {
  type: string;
  text?: string;
}

interface AnthropicResponse {
  content: AnthropicMessage[];
}

/**
 * Anthropic Mock 分类器
 * 输出与规则版相同结构的 mock 结果
 */
export class AnthropicMockClassifier implements LLMClassifier {
  private model: string;

  constructor(model: string = 'claude-sonnet-4-20250514') {
    this.model = model;
  }

  async classify(text: string): Promise<SentimentResult> {
    // 模拟 API 延迟（生产环境会调用真实 API）
    await new Promise(resolve => setTimeout(resolve, 50));

    // 使用规则版分类器生成结果（mock 模式保持一致性）
    const ruleResult = classifySentiment(text);

    // 添加 mock 标记（用于区分来源）
    return {
      ...ruleResult,
      keywords: [...ruleResult.keywords, '[LLM-mock]'],
    };
  }
}

/**
 * Anthropic API 分类器（真实调用，可选实现）
 */
export class AnthropicAPIClassifier implements LLMClassifier {
  private apiKey: string;
  private model: string;
  private baseUrl: string = 'https://api.anthropic.com/v1/messages';

  constructor(apiKey: string, model: string = 'claude-sonnet-4-20250514') {
    this.apiKey = apiKey;
    this.model = model;
  }

  async classify(text: string): Promise<SentimentResult> {
    const response = await this.callAnthropicAPI(text);
    return this.parseResponse(response, text);
  }

  private async callAnthropicAPI(text: string): Promise<AnthropicResponse> {
    const payload = {
      model: this.model,
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: `你是一个中文医疗随访情感分析专家。请分析以下随访记录的情感倾向。

分析文本：${text}

请以JSON格式返回分析结果，包含：
- label: 情感标签（positive/negative/neutral）
- score: 情感强度评分（-1到1，负数表示负面，正数表示正面）
- keywords: 提取到的情感关键词数组

只返回JSON，不要有其他内容。`,
        },
      ],
    };

    const response = await fetch(this.baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(`Anthropic API 错误: ${response.status} ${response.statusText}`);
    }

    return (await response.json()) as AnthropicResponse;
  }

  private parseResponse(response: AnthropicResponse, originalText: string): SentimentResult {
    try {
      const text = response.content[0]?.text || '{}';
      // 尝试解析 JSON
      const parsed = JSON.parse(text);
      return {
        label: parsed.label || 'neutral',
        score: parsed.score || 0,
        keywords: parsed.keywords || [],
      };
    } catch {
      // 解析失败，fallback 到规则版
      return classifySentiment(originalText);
    }
  }
}

/**
 * 检查 API key 是否存在
 */
export function hasApiKey(): boolean {
  const apiKey = process.env.ANTHROPIC_API_KEY || process.env.LLM_API_KEY;
  return Boolean(apiKey && apiKey.length > 0);
}

/**
 * 获取 API key
 */
export function getApiKey(): string | undefined {
  return process.env.ANTHROPIC_API_KEY || process.env.LLM_API_KEY;
}

/**
 * 获取配置的模型
 */
export function getModel(): string {
  return process.env.LLM_MODEL || 'claude-sonnet-4-20250514';
}

/**
 * 自动选择分类器（根据环境变量）
 */
export function selectClassifier(): LLMClassifier {
  if (hasApiKey()) {
    const apiKey = getApiKey()!;
    const model = getModel();
    return new AnthropicAPIClassifier(apiKey, model);
  }
  return new AnthropicMockClassifier(getModel());
}

/**
 * Hybrid 情感分析器
 * 优先使用 LLM，失败时 fallback 到规则版
 */
export class HybridSentimentAnalyzer {
  private llmClassifier: LLMClassifier;
  private fallbackClassifier = classifySentiment;

  constructor(llmClassifier?: LLMClassifier) {
    this.llmClassifier = llmClassifier || selectClassifier();
  }

  /**
   * 分析文本情感
   * @param text 待分析文本
   * @param useLlm 是否强制使用 LLM（false 时使用规则版）
   */
  async analyze(text: string, useLlm: boolean = true): Promise<SentimentResult> {
    if (!useLlm) {
      return this.fallbackClassifier(text);
    }

    try {
      return await this.llmClassifier.classify(text);
    } catch (error) {
      warn('LLM 分类失败，fallback 到规则版', { error: String(error) });
      return this.fallbackClassifier(text);
    }
  }

  /**
   * 批量分析
   */
  async analyzeBatch(texts: string[], useLlm: boolean = true): Promise<SentimentResult[]> {
    const results: SentimentResult[] = [];
    for (const text of texts) {
      const result = await this.analyze(text, useLlm);
      results.push(result);
    }
    return results;
  }
}

/**
 * 获取分类器信息
 */
export function getClassifierInfo(): { type: string; model: string } {
  if (hasApiKey()) {
    return {
      type: 'Anthropic API',
      model: getModel(),
    };
  }
  return {
    type: 'Mock (规则版兼容)',
    model: getModel(),
  };
}
