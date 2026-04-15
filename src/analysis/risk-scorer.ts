/**
 * 多因子风险评分引擎
 * 综合情感得分、症状严重程度、症状数量、呼叫角色生成最终风险评分
 */

import { SentimentResult } from './sentiment-classifier';
import { SymptomTag, groupByCategory } from './symptom-extractor';

export type RiskLevel = 'high' | 'moderate' | 'low';

export interface RiskResult {
  patientId: string;
  recordDate: string;      // 记录日期
  score: number;           // 0-1 综合风险评分
  level: RiskLevel;        // 风险等级
  factors: {
    sentimentScore: number;    // 情感得分因子 (0-1, 越高越危险)
    symptomSeverity: number;  // 症状严重程度因子 (0-1)
    symptomCount: number;     // 症状数量
    callerRole: number;       // 呼叫角色因子 (0-1, 患者本人更高)
  };
  symptoms: SymptomTag[];     // 症状标签列表
  sentimentResult: SentimentResult;  // 情感分析结果
  callerRole: 'patient' | 'family' | 'nurse';  // 呼叫角色
}

/**
 * 呼叫角色权重（患者本人 > 家属 > 护士）
 * 患者自述权重最高（信息最直接），护士次之，家属最低
 */
export function callerRoleWeight(role: 'patient' | 'family' | 'nurse'): number {
  switch (role) {
    case 'patient': return 1.0;
    case 'family':  return 0.7;
    case 'nurse':   return 0.5;
    default:        return 0.5;
  }
}

/**
 * 症状严重程度权重
 * 发热/胸痛 > 轻微疼痛 > 偶发不适
 */
export function symptomSeverityWeight(tags: SymptomTag[]): number {
  if (tags.length === 0) return 0;

  // 严重症状映射到权重
  const severeSymptoms = ['fever', 'circulatory'];
  const moderateSymptoms = ['respiratory', 'digestive', 'neurological'];
  const mildSymptoms = ['skin', 'pain', 'other'];

  let totalWeight = 0;

  for (const tag of tags) {
    let weight: number;
    if (severeSymptoms.includes(tag.category)) {
      weight = 1.0;
    } else if (moderateSymptoms.includes(tag.category)) {
      weight = 0.7;
    } else {
      weight = 0.4;
    }

    // 按 severity 调整
    const severityMultipliers: Record<string, number> = {
      severe: 1.0,
      moderate: 0.7,
      mild: 0.4,
    };
    weight *= severityMultipliers[tag.severity] || 0.5;

    // 高风险词加权
    const highRiskWords = ['发热', '胸痛', '呼吸困难', '意识模糊', '晕厥', '心律不齐', '剧痛', '高热'];
    if (highRiskWords.includes(tag.word)) {
      weight = Math.min(1.0, weight * 1.3);
    }

    totalWeight += weight;
  }

  // 取平均值并限制在 0-1
  return Math.min(1.0, totalWeight / tags.length);
}

/**
 * 计算综合风险评分
 * 公式: 情感得分 × 0.4 + 症状严重程度 × 0.4 + 呼叫角色权重 × 0.2
 */
export function calculateCompositeScore(
  sentimentResult: SentimentResult,
  symptomTags: SymptomTag[],
  callerRole: 'patient' | 'family' | 'nurse'
): number {
  // 情感得分: sentimentResult.score 范围是 -1 到 +1
  // 转为 0-1 (负向情感越高则风险越高)
  const sentimentFactor = (1 - sentimentResult.score) / 2;  // 负向(-1) -> 1.0, 正向(+1) -> 0.0

  // 症状严重程度
  const symptomSeverity = symptomSeverityWeight(symptomTags);

  // 呼叫角色权重
  const roleFactor = callerRoleWeight(callerRole);

  // 综合评分
  const composite =
    sentimentFactor * 0.4 +
    symptomSeverity * 0.4 +
    roleFactor * 0.2;

  return Math.round(Math.min(1, Math.max(0, composite)) * 100) / 100;
}

/**
 * 分配风险等级
 * >0.7=high, 0.4-0.7=moderate, <0.4=low
 */
export function assignRiskLevel(score: number): RiskLevel {
  if (score > 0.7) return 'high';
  if (score >= 0.4) return 'moderate';
  return 'low';
}

/**
 * 计算基础评分（返回各因子详情）
 */
export function calculateBaseScore(
  sentimentResult: SentimentResult,
  symptomTags: SymptomTag[],
  callerRole: 'patient' | 'family' | 'nurse'
): RiskResult {
  const sentimentFactor = (1 - sentimentResult.score) / 2;
  const symptomSeverity = symptomSeverityWeight(symptomTags);
  const roleFactor = callerRoleWeight(callerRole);

  const score = calculateCompositeScore(sentimentResult, symptomTags, callerRole);

  return {
    patientId: '',  // 待填充
    recordDate: '', // 待填充
    score,
    level: assignRiskLevel(score),
    factors: {
      sentimentScore: Math.round(sentimentFactor * 100) / 100,
      symptomSeverity: Math.round(symptomSeverity * 100) / 100,
      symptomCount: symptomTags.length,
      callerRole: Math.round(roleFactor * 100) / 100,
    },
    symptoms: symptomTags,
    sentimentResult,
    callerRole,  // 添加呼叫角色
  };
}

/**
 * 批量评分入口
 */
export function scoreAll(
  records: Array<{
    patientId: string;
    recordDate: string;
    callerRole: 'patient' | 'family' | 'nurse';
    sentimentResult: SentimentResult;
    symptomTags: SymptomTag[];
  }>
): RiskResult[] {
  return records.map((record) => {
    const result = calculateBaseScore(
      record.sentimentResult,
      record.symptomTags,
      record.callerRole
    );
    result.patientId = record.patientId;
    result.recordDate = record.recordDate;
    result.callerRole = record.callerRole;
    return result;
  });
}

/**
 * 按风险等级筛选
 */
export function filterByLevel(results: RiskResult[], level: RiskLevel): RiskResult[] {
  return results.filter((r) => r.level === level);
}

/**
 * 获取高风险预警列表
 */
export function getHighRiskAlerts(results: RiskResult[], threshold = 0.7): RiskResult[] {
  return results.filter((r) => r.score > threshold).sort((a, b) => b.score - a.score);
}

/**
 * 风险统计摘要
 */
export interface RiskSummary {
  total: number;
  high: number;
  moderate: number;
  low: number;
  avgScore: number;
}

export function getRiskSummary(results: RiskResult[]): RiskSummary {
  const summary: RiskSummary = {
    total: results.length,
    high: 0,
    moderate: 0,
    low: 0,
    avgScore: 0,
  };

  if (results.length === 0) return summary;

  let totalScore = 0;
  for (const r of results) {
    totalScore += r.score;
    if (r.level === 'high') summary.high++;
    else if (r.level === 'moderate') summary.moderate++;
    else summary.low++;
  }

  summary.avgScore = Math.round((totalScore / results.length) * 100) / 100;
  return summary;
}
