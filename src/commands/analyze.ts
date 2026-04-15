import chalk from 'chalk';
import { loadFollowupData, FollowupRecord } from '../data/loader.js';
import { classifySentiment, SentimentResult } from '../analysis/sentiment-classifier.js';
import { extractSymptomTags, SymptomTag } from '../analysis/symptom-extractor.js';
import {
  scoreAll,
  RiskResult,
  getRiskSummary,
  RiskSummary,
  getHighRiskAlerts,
} from '../analysis/risk-scorer.js';
import { HybridSentimentAnalyzer, getClassifierInfo } from '../analysis/sentiment-llm.js';
import { info, warn, error } from '../utils/logger.js';
import { isAppError } from '../utils/errors.js';
import { globMatch, isGlobPattern } from '../utils/glob.js';
import { interactiveFilter } from '../utils/interactive-filter.js';

export interface AnalyzeOptions {
  inputPath: string;
  outputDir: string;
  threshold: number;
  verbose: boolean;
  useLlm: boolean;
  interactive: boolean;
}

export interface BatchAnalyzeOptions extends AnalyzeOptions {
  batchMode: boolean;
}

/**
 * 加载数据（支持通配符批量加载）
 */
async function loadData(inputPath: string): Promise<FollowupRecord[]> {
  try {
    const result = loadFollowupData(inputPath);
    if (result.errors.length > 0) {
      warn(`跳过 ${result.errors.length} 条无效记录`, { errors: result.errors });
      console.warn(chalk.yellow(`警告: 跳过 ${result.errors.length} 条无效记录`));
    }
    return result.records;
  } catch (e: any) {
    if (isAppError(e)) {
      error(`加载数据失败: ${e.message}`);
      throw e;
    }
    error(`加载数据失败: ${e.message}`);
    throw new Error(`加载数据失败: ${e.message}`);
  }
}

/**
 * 批量加载多个文件
 */
async function batchLoad(patterns: string[]): Promise<{ records: FollowupRecord[]; fileCount: number; totalRecords: number }> {
  const allRecords: FollowupRecord[] = [];
  const files: string[] = [];

  // 收集所有匹配的文件
  for (const pattern of patterns) {
    if (isGlobPattern(pattern)) {
      const matched = globMatch(pattern);
      files.push(...matched);
      if (matched.length === 0) {
        warn(`模式 ${pattern} 没有匹配到任何文件`);
        console.warn(chalk.yellow(`警告: 模式 ${pattern} 没有匹配到任何文件`));
      }
    } else {
      files.push(pattern);
    }
  }

  if (files.length === 0) {
    throw new Error('没有找到任何匹配的文件');
  }

  // 去重
  const uniqueFiles = [...new Set(files)];

  // 加载每个文件
  for (const file of uniqueFiles) {
    try {
      const records = await loadData(file);
      allRecords.push(...records);
      info(`已加载文件: ${file} (${records.length} 条记录)`, { file, recordCount: records.length });
    } catch (e: any) {
      warn(`加载文件失败: ${file} - ${e.message}`);
      console.warn(chalk.yellow(`警告: 加载文件失败 ${file}: ${e.message}`));
    }
  }

  return {
    records: allRecords,
    fileCount: uniqueFiles.length,
    totalRecords: allRecords.length,
  };
}

/**
 * 串联分析流程
 */
async function pipelineProcess(records: FollowupRecord[], useLlm: boolean): Promise<RiskResult[]> {
  const analyzer = new HybridSentimentAnalyzer();

  // 提取症状（同步，不依赖 LLM）
  const symptomTagsList = records.map(record => extractSymptomTags(record.callContent));

  // 批量情感分析（支持 LLM 或规则版）
  const sentimentResults = await analyzer.analyzeBatch(
    records.map(r => r.callContent),
    useLlm
  );

  // 构建评分输入
  const scoredRecords = records.map((record, idx) => ({
    patientId: record.patientId,
    recordDate: record.recordDate,
    callerRole: record.callerRole,
    sentimentResult: sentimentResults[idx],
    symptomTags: symptomTagsList[idx],
  }));

  return scoreAll(scoredRecords);
}

/**
 * 获取风险等级颜色
 */
function getRiskColor(level: string): (str: string) => string {
  switch (level) {
    case 'high':
      return chalk.red;
    case 'moderate':
      return chalk.yellow;
    case 'low':
      return chalk.green;
    default:
      return chalk.gray;
  }
}

/**
 * 获取风险等级标签
 */
function getRiskLabel(level: string): string {
  switch (level) {
    case 'high':
      return '[高风险]';
    case 'moderate':
      return '[中风险]';
    case 'low':
      return '[低风险]';
    default:
      return '[未知]';
  }
}

/**
 * 打印统计摘要
 */
function printSummary(summary: RiskSummary, fileCount: number = 1): void {
  console.log('\n' + chalk.bold('═'.repeat(50)));
  console.log(chalk.bold('  预警统计分析'));
  if (fileCount > 1) {
    console.log(chalk.gray(`  (汇总 ${fileCount} 个文件)`));
  }
  console.log(chalk.bold('═'.repeat(50)));

  console.log(`  总记录数: ${chalk.white(summary.total)}`);

  const highColor = summary.high > 0 ? chalk.red : chalk.gray;
  const moderateColor = summary.moderate > 0 ? chalk.yellow : chalk.gray;
  const lowColor = summary.low > 0 ? chalk.green : chalk.gray;

  console.log(`  ${highColor('●')} 高风险: ${highColor(summary.high.toString())} 人`);
  console.log(`  ${moderateColor('●')} 中风险: ${moderateColor(summary.moderate.toString())} 人`);
  console.log(`  ${lowColor('●')} 低风险: ${lowColor(summary.low.toString())} 人`);

  console.log(`  平均风险评分: ${chalk.cyan(summary.avgScore.toFixed(2))}`);
  console.log(chalk.bold('═'.repeat(50)) + '\n');
}

/**
 * 打印单条预警详情
 */
function printPatientDetail(result: RiskResult, _threshold: number): void {
  const color = getRiskColor(result.level);
  const label = getRiskLabel(result.level);

  console.log(color(`${label} ${chalk.bold('患者ID:')} ${result.patientId}`));
  console.log(`  ${chalk.gray('风险评分:')} ${color(result.score.toFixed(2))} / 1.00`);

  // 因子拆解
  console.log(`  ${chalk.gray('因子拆解:')}`);
  console.log(`    情感得分: ${(result.factors.sentimentScore).toFixed(2)} (负向情感风险)`);
  console.log(`    症状严重: ${(result.factors.symptomSeverity).toFixed(2)}`);
  console.log(`    症状数量: ${result.factors.symptomCount}`);
  console.log(`    呼叫角色: ${(result.factors.callerRole).toFixed(2)}`);

  // 情感结果
  const sentColor = result.sentimentResult.label === 'negative' ? chalk.red :
                    result.sentimentResult.label === 'positive' ? chalk.green : chalk.gray;
  console.log(`  ${chalk.gray('情感分析:')} ${sentColor(result.sentimentResult.label)} (${result.sentimentResult.score.toFixed(2)})`);
  if (result.sentimentResult.keywords.length > 0) {
    console.log(`    ${chalk.gray('情感词:')} ${result.sentimentResult.keywords.join(', ')}`);
  }

  // 症状标签
  if (result.symptoms.length > 0) {
    const symptomStr = result.symptoms
      .map(s => `${s.word}[${s.category}]`)
      .join(', ');
    console.log(`  ${chalk.gray('症状:')} ${symptomStr}`);
  }

  console.log();
}

/**
 * 带颜色的CLI输出
 */
function consoleOutput(results: RiskResult[], threshold: number): void {
  // 按风险评分降序排列
  const sorted = [...results].sort((a, b) => b.score - a.score);

  // 高风险预警（超过阈值）
  const highRisk = sorted.filter(r => r.score > threshold);
  if (highRisk.length > 0) {
    console.log(chalk.red.bold('\n⚠ 高风险预警 (共 ' + highRisk.length + ' 人):'));
    console.log(chalk.red('─'.repeat(50)));
    for (const r of highRisk) {
      printPatientDetail(r, threshold);
    }
  }

  // 中风险
  const moderateRisk = sorted.filter(r => r.score >= 0.4 && r.score <= threshold);
  if (moderateRisk.length > 0) {
    console.log(chalk.yellow.bold('\n● 中风险关注 (共 ' + moderateRisk.length + ' 人):'));
    console.log(chalk.yellow('─'.repeat(50)));
    for (const r of moderateRisk) {
      printPatientDetail(r, threshold);
    }
  }

  // 低风险
  const lowRisk = sorted.filter(r => r.score < 0.4);
  if (lowRisk.length > 0) {
    console.log(chalk.green.bold('\n○ 低风险 (共 ' + lowRisk.length + ' 人，仅展示前5条):'));
    console.log(chalk.green('─'.repeat(50)));
    for (const r of lowRisk.slice(0, 5)) {
      printPatientDetail(r, threshold);
    }
    if (lowRisk.length > 5) {
      console.log(chalk.gray(`  ... 还有 ${lowRisk.length - 5} 条低风险记录`));
    }
  }
}

/**
 * 批量模式控制台输出
 */
function batchConsoleOutput(results: RiskResult[], threshold: number, fileCount: number): void {
  const sorted = [...results].sort((a, b) => b.score - a.score);

  // 高风险预警
  const highRisk = sorted.filter(r => r.score > threshold);
  if (highRisk.length > 0) {
    console.log(chalk.red.bold(`\n⚠ 高风险预警 (共 ${highRisk.length} 人，来源 ${fileCount} 个文件):`));
    console.log(chalk.red('─'.repeat(50)));
    for (const r of highRisk) {
      printPatientDetail(r, threshold);
    }
  }

  // 中风险
  const moderateRisk = sorted.filter(r => r.score >= 0.4 && r.score <= threshold);
  if (moderateRisk.length > 0) {
    console.log(chalk.yellow.bold(`\n● 中风险关注 (共 ${moderateRisk.length} 人):`));
    console.log(chalk.yellow('─'.repeat(50)));
    for (const r of moderateRisk) {
      printPatientDetail(r, threshold);
    }
  }

  // 低风险
  const lowRisk = sorted.filter(r => r.score < 0.4);
  if (lowRisk.length > 0) {
    console.log(chalk.green.bold(`\n○ 低风险 (共 ${lowRisk.length} 人，仅展示前5条):`));
    console.log(chalk.green('─'.repeat(50)));
    for (const r of lowRisk.slice(0, 5)) {
      printPatientDetail(r, threshold);
    }
    if (lowRisk.length > 5) {
      console.log(chalk.gray(`  ... 还有 ${lowRisk.length - 5} 条低风险记录`));
    }
  }
}

/**
 * 主分析命令
 */
export async function analyze(opts: AnalyzeOptions): Promise<void> {
  const { inputPath, threshold, verbose, useLlm, interactive } = opts;

  info('开始分析任务', { inputPath, threshold, verbose });

  // 检测是否使用通配符
  const isBatch = isGlobPattern(inputPath);

  let records: FollowupRecord[];
  let fileCount = 1;

  if (isBatch) {
    // 批量模式
    if (verbose) {
      console.log(chalk.gray(`批量模式: 检测到通配符模式 ${inputPath}`));
    }

    try {
      const batchResult = await batchLoad([inputPath]);
      records = batchResult.records;
      fileCount = batchResult.fileCount;
      info('批量数据加载成功', { fileCount, recordCount: records.length });
    } catch (e: any) {
      console.error(chalk.red(`\n错误: ${e.message}`));
      process.exit(1);
    }
  } else {
    // 单文件模式
    if (verbose) {
      console.log(chalk.gray(`输入文件: ${inputPath}`));
      console.log(chalk.gray(`风险阈值: ${threshold}`));
    }

    try {
      records = await loadData(inputPath);
      info('数据加载成功', { recordCount: records.length });
    } catch (e: any) {
      console.error(chalk.red(`\n错误: ${e.message}`));
      process.exit(1);
    }
  }

  if (records.length === 0) {
    error('没有找到有效的随访记录');
    console.error(chalk.red('\n错误: 没有找到有效的随访记录'));
    process.exit(1);
  }

  if (verbose) {
    console.log(chalk.gray(`加载了 ${records.length} 条记录`));
    if (isBatch) {
      console.log(chalk.gray(`来自 ${fileCount} 个文件`));
    }
  }

  // 执行分析流程
  if (verbose) {
    console.log(chalk.gray('正在执行分析流程...'));
    const classifierInfo = getClassifierInfo();
    console.log(chalk.gray(`分类器: ${classifierInfo.type} (${classifierInfo.model})`));
  }

  let results: RiskResult[];
  try {
    results = await pipelineProcess(records, useLlm);
    info('分析流程执行成功', { analyzedCount: results.length });
  } catch (e: any) {
    error(`分析失败: ${e.message}`);
    console.error(chalk.red(`\n分析失败: ${e.message}`));
    process.exit(1);
  }

  // 打印摘要
  const summary = getRiskSummary(results);
  printSummary(summary, fileCount);
  info('分析完成', { summary });

  // 交互式筛选
  if (interactive) {
    try {
      results = await interactiveFilter(results);
      info('交互式筛选完成', { filteredCount: results.length });
    } catch (e: any) {
      warn(`交互式筛选被中断: ${e.message}`);
      console.log(chalk.yellow('\n筛选已取消，继续显示全部结果...\n'));
    }
  }

  // 打印预警列表
  if (isBatch) {
    batchConsoleOutput(results, threshold, fileCount);
  } else {
    consoleOutput(results, threshold);
  }

  // 高风险提醒
  const highAlerts = getHighRiskAlerts(results, threshold);
  if (highAlerts.length > 0) {
    info(`发现 ${highAlerts.length} 名高风险患者`, { highAlerts: highAlerts.map(a => a.patientId) });
    console.log(chalk.red.bold(`\n提醒: 发现 ${highAlerts.length} 名高风险患者，请重点关注！`));
  }
}
