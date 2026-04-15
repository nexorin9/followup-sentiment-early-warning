import * as fs from 'fs';
import * as path from 'path';
import chalk from 'chalk';
import Papa from 'papaparse';
import { loadFollowupData, FollowupRecord } from '../data/loader.js';
import { classifySentiment, SentimentResult } from '../analysis/sentiment-classifier.js';
import { extractSymptomTags, SymptomTag } from '../analysis/symptom-extractor.js';
import { scoreAll, RiskResult, RiskLevel } from '../analysis/risk-scorer.js';
import { info, warn, error } from '../utils/logger.js';
import { isAppError } from '../utils/errors.js';
import { globMatch, isGlobPattern } from '../utils/glob.js';

export interface ExportOptions {
  inputPath: string;
  outputDir: string;
  threshold: number;
  verbose: boolean;
}

/**
 * 加载数据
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
 * 执行分析流程
 */
function pipelineProcess(records: FollowupRecord[]): RiskResult[] {
  const analyzed = records.map((record) => {
    const sentimentResult: SentimentResult = classifySentiment(record.callContent);
    const symptomTags: SymptomTag[] = extractSymptomTags(record.callContent);

    return {
      patientId: record.patientId,
      recordDate: record.recordDate,
      callerRole: record.callerRole,
      sentimentResult,
      symptomTags,
    };
  });

  return scoreAll(analyzed);
}

/**
 * 转换风险等级为中文标签
 */
function getRiskLevelLabel(level: RiskLevel): string {
  switch (level) {
    case 'high': return '高风险';
    case 'moderate': return '中风险';
    case 'low': return '低风险';
    default: return '未知';
  }
}

/**
 * 将预警结果转换为 CSV 格式字符串
 */
export function toCSV(results: RiskResult[]): string {
  const header = [
    '患者ID',
    '风险评分',
    '风险等级',
    '情感标签',
    '情感得分',
    '症状列表',
    '呼叫角色',
    '记录日期',
  ];

  const rows = results.map((r) => [
    r.patientId,
    r.score.toFixed(2),
    getRiskLevelLabel(r.level),
    r.sentimentResult.label,
    r.sentimentResult.score.toFixed(2),
    r.symptoms.map(s => s.word).join('; '),
    r.sentimentResult.keywords.join('; '),
    r.callerRole,
  ]);

  return [header.join(','), ...rows.map(r => r.join(','))].join('\n');
}

/**
 * 将预警结果转换为 JSON 格式
 */
export function toJSON(results: RiskResult[]): string {
  const exportData = results.map((r) => ({
    patientId: r.patientId,
    score: r.score,
    level: r.level,
    levelLabel: getRiskLevelLabel(r.level),
    factors: {
      sentimentScore: r.factors.sentimentScore,
      symptomSeverity: r.factors.symptomSeverity,
      symptomCount: r.factors.symptomCount,
      callerRole: r.factors.callerRole,
    },
    symptoms: r.symptoms.map(s => ({
      word: s.word,
      category: s.category,
      severity: s.severity,
    })),
    sentiment: {
      label: r.sentimentResult.label,
      score: r.sentimentResult.score,
      keywords: r.sentimentResult.keywords,
    },
    callerRole: r.callerRole,
  }));

  return JSON.stringify(exportData, null, 2);
}

/**
 * 确保输出目录存在
 */
function ensureOutputDir(outputDir: string): void {
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }
}

/**
 * 导出预警数据为主函数
 */
export async function exportData(opts: ExportOptions): Promise<void> {
  const { inputPath, outputDir, verbose } = opts;

  info('开始数据导出任务', { inputPath, outputDir, verbose });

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
      console.log(chalk.gray(`输出目录: ${outputDir}`));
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
  }

  let results: RiskResult[];
  try {
    results = pipelineProcess(records);
    info('分析流程执行成功', { analyzedCount: results.length });
  } catch (e: any) {
    error(`分析失败: ${e.message}`);
    console.error(chalk.red(`\n分析失败: ${e.message}`));
    process.exit(1);
  }

  // 确保输出目录存在
  ensureOutputDir(outputDir);

  // 导出 CSV
  const csvPath = path.join(outputDir, 'warnings.csv');
  try {
    const csvContent = toCSV(results);
    fs.writeFileSync(csvPath, '\ufeff' + csvContent, 'utf8'); // BOM for Excel compatibility
    info('CSV导出成功', { csvPath });
    console.log(chalk.green(`✓ CSV 已导出: ${csvPath}`));
  } catch (e: any) {
    error(`导出 CSV 失败: ${e.message}`);
    console.error(chalk.red(`\n导出 CSV 失败: ${e.message}`));
    process.exit(1);
  }

  // 导出 JSON
  const jsonPath = path.join(outputDir, 'warnings.json');
  try {
    const jsonContent = toJSON(results);
    fs.writeFileSync(jsonPath, jsonContent, 'utf8');
    info('JSON导出成功', { jsonPath });
    console.log(chalk.green(`✓ JSON 已导出: ${jsonPath}`));
  } catch (e: any) {
    error(`导出 JSON 失败: ${e.message}`);
    console.error(chalk.red(`\n导出 JSON 失败: ${e.message}`));
    process.exit(1);
  }

  // 打印统计摘要
  const total = results.length;
  const high = results.filter(r => r.level === 'high').length;
  const moderate = results.filter(r => r.level === 'moderate').length;
  const low = results.filter(r => r.level === 'low').length;

  console.log('\n' + chalk.bold('═'.repeat(50)));
  console.log(chalk.bold('  导出统计'));
  if (isBatch) {
    console.log(chalk.gray(`  (汇总 ${fileCount} 个文件)`));
  }
  console.log(chalk.bold('═'.repeat(50)));
  console.log(`  总记录数: ${chalk.white(total.toString())}`);
  console.log(`  ${chalk.red('●')} 高风险: ${chalk.red(high.toString())} 人`);
  console.log(`  ${chalk.yellow('●')} 中风险: ${chalk.yellow(moderate.toString())} 人`);
  console.log(`  ${chalk.green('●')} 低风险: ${chalk.green(low.toString())} 人`);
  console.log(chalk.bold('═'.repeat(50)));

  console.log(chalk.cyan(`\n导出完成！共 ${total} 条预警记录。`));
  info('数据导出完成', { total, high, moderate, low, csvPath, jsonPath });
}