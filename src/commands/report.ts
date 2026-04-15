/**
 * CLI 报告生成命令
 * 生成 HTML 可视化仪表盘（ECharts 图表）
 * 支持批量分析模式
 */

import chalk from 'chalk';
import path from 'path';
import fs from 'fs';
import ejs from 'ejs';
import { loadFollowupData, FollowupRecord } from '../data/loader.js';
import { classifySentiment, SentimentResult } from '../analysis/sentiment-classifier.js';
import { extractSymptomTags, SymptomTag } from '../analysis/symptom-extractor.js';
import {
  scoreAll,
  RiskResult,
  getRiskSummary,
  RiskSummary,
} from '../analysis/risk-scorer.js';
import {
  generateRiskPieChartData,
  generateTimelineData,
  PieChartData,
  TimelineData,
  calculateStats,
  EnhancedStats,
  statCardsHTML,
  progressBar,
  comparisonNote,
  aggregateSymptoms,
  symptomByRiskLevel,
  symptomTrend,
  symptomFrequencyTable,
  symptomByRiskHTML,
  symptomHeatmap,
  symptomAggregationSummary,
  generateSymptomTrendChartOptions,
  SymptomAggregation,
  generateMethodologySection,
} from '../reports/report-generator.js';
import {
  convertToTableRows,
  buildPaginatedTable,
  buildAllDetailModals,
  WarningTableRow,
} from '../reports/table-renderer.js';
import { info, warn, error } from '../utils/logger.js';
import { isAppError } from '../utils/errors.js';
import { globMatch, isGlobPattern } from '../utils/glob.js';

// EJS 模板路径
const TEMPLATE_PATH = path.join(__dirname, '../../templates/report.ejs');

export interface ReportOptions {
  inputPath: string;
  outputDir: string;
  threshold: number;
  verbose: boolean;
}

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

function ensureOutputDir(outputDir: string): void {
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }
}

function callerRoleFromWeight(weight: number): string {
  if (weight >= 0.9) return '本人';
  if (weight >= 0.6) return '家属';
  return '护士';
}

async function renderReportWithEJS(results: RiskResult[], summary: RiskSummary, fileCount: number = 1): Promise<string> {
  const pieData = generateRiskPieChartData(results);
  const timelineData = generateTimelineData(results);

  // 计算增强统计信息
  const stats: EnhancedStats = calculateStats(results, fileCount);

  // 按风险评分排序
  const sortedResults = [...results].sort((a, b) => b.score - a.score);

  // 转换 RiskResult 为表格行数据
  const tableRows: WarningTableRow[] = convertToTableRows(sortedResults);

  // 生成分页表格
  const { tableHtml, paginationHtml } = buildPaginatedTable(tableRows, 1, 20);

  // 生成详情弹窗
  const detailModals = buildAllDetailModals(tableRows);

  // 生成增强统计 HTML
  const statsCards = statCardsHTML(stats);
  const progress = progressBar(stats);
  const comparison = comparisonNote(stats);

  // 方法学说明 HTML
  const methodologyHtml = generateMethodologySection();

  // 症状聚合分析
  const agg: SymptomAggregation = {
    frequencies: aggregateSymptoms(results),
    byRiskLevel: symptomByRiskLevel(results),
    trend: symptomTrend(results),
    totalSymptomCount: results.reduce((sum, r) => sum + r.symptoms.length, 0),
    uniqueSymptomCount: new Set(results.flatMap((r) => r.symptoms.map((s) => s.word))).size,
  };
  const symptomSummaryCards = symptomAggregationSummary(agg);
  const symptomFrequencyHtml = symptomFrequencyTable(agg.frequencies);
  const symptomByRiskHtml = symptomByRiskHTML(agg.byRiskLevel);
  const symptomTrendOptions = generateSymptomTrendChartOptions(agg.trend);

  const template = fs.readFileSync(TEMPLATE_PATH, 'utf-8');

  const html = ejs.render(template, {
    generatedAt: new Date().toLocaleString('zh-CN'),
    summary,
    pieData,
    timelineData,
    warningTableRows: tableHtml,
    detailModals: detailModals,
    statsCards,
    progress,
    comparison,
    symptomSummaryCards,
    symptomFrequencyHtml,
    symptomByRiskHtml,
    symptomTrendOptions,
    methodologyHtml,
  }, {
    rmWhitespace: true,
  });

  return html;
}

export async function report(opts: ReportOptions): Promise<void> {
  const { inputPath, outputDir, verbose } = opts;

  info('开始报告生成任务', { inputPath, outputDir, verbose });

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

  // 生成报告
  const summary = getRiskSummary(results);

  if (verbose) {
    console.log(chalk.gray('正在生成 HTML 报告...'));
  }

  ensureOutputDir(outputDir);

  let reportHTML: string;
  try {
    reportHTML = await renderReportWithEJS(results, summary, fileCount);
    info('报告渲染成功');
  } catch (e: any) {
    error(`报告渲染失败: ${e.message}`);
    console.error(chalk.red(`\n报告渲染失败: ${e.message}`));
    process.exit(1);
  }

  const reportPath = path.join(outputDir, 'report.html');

  try {
    fs.writeFileSync(reportPath, reportHTML, 'utf-8');
    info('报告已保存', { reportPath });
    console.log(chalk.green(`\n✓ 报告已生成: ${reportPath}`));
    if (isBatch) {
      console.log(chalk.gray(`  (汇总 ${fileCount} 个文件)`));
    }
    console.log(chalk.gray(`  高危: ${summary.high} | 中危: ${summary.moderate} | 低危: ${summary.low}`));
  } catch (e: any) {
    error(`报告生成失败: ${e.message}`);
    console.error(chalk.red(`\n报告生成失败: ${e.message}`));
    process.exit(1);
  }
}