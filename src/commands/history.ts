import chalk from 'chalk';
import * as fs from 'fs';
import * as path from 'path';
import { loadFollowupData, FollowupRecord } from '../data/loader.js';
import { classifySentiment, SentimentResult } from '../analysis/sentiment-classifier.js';
import { extractSymptomTags, SymptomTag } from '../analysis/symptom-extractor.js';
import { scoreAll, RiskResult, assignRiskLevel } from '../analysis/risk-scorer.js';
import { info, warn, error } from '../utils/logger.js';
import { isAppError } from '../utils/errors.js';

export interface HistoryOptions {
  inputPath: string;
  patientId: string;
  outputDir: string;
  verbose: boolean;
}

/**
 * 患者历史记录及风险趋势
 */
export interface PatientHistory {
  patientId: string;
  records: PatientRecordDetail[];
  trend: 'improving' | 'stable' | 'worsening' | 'insufficient_data';
  summary: {
    totalRecords: number;
    avgScore: number;
    latestScore: number;
    riskLevel: 'high' | 'moderate' | 'low';
  };
}

export interface PatientRecordDetail {
  recordDate: string;
  callContent: string;
  callerRole: string;
  duration?: number;
  riskResult: RiskResult;
}

/**
 * 根据患者ID查询随访记录
 */
export function findByPatientId(records: FollowupRecord[], patientId: string): FollowupRecord[] {
  return records
    .filter(r => r.patientId.toLowerCase() === patientId.toLowerCase())
    .sort((a, b) => new Date(a.recordDate).getTime() - new Date(b.recordDate).getTime());
}

/**
 * 构建患者历史时间线
 */
export function buildHistoryTimeline(records: FollowupRecord[]): PatientHistory {
  if (records.length === 0) {
    return {
      patientId: '',
      records: [],
      trend: 'insufficient_data',
      summary: {
        totalRecords: 0,
        avgScore: 0,
        latestScore: 0,
        riskLevel: 'low',
      },
    };
  }

  // 分析每条记录
  const analyzedRecords: PatientRecordDetail[] = records.map(record => {
    const sentimentResult: SentimentResult = classifySentiment(record.callContent);
    const symptomTags: SymptomTag[] = extractSymptomTags(record.callContent);

    // 构建评分输入
    const scoredRecords = [{
      patientId: record.patientId,
      recordDate: record.recordDate,
      callerRole: record.callerRole,
      sentimentResult,
      symptomTags,
    }];

    const riskResults = scoreAll(scoredRecords);
    const riskResult = riskResults[0];

    return {
      recordDate: record.recordDate,
      callContent: record.callContent,
      callerRole: record.callerRole,
      duration: record.duration,
      riskResult,
    };
  });

  // 计算趋势
  const trend = calculateTrend(analyzedRecords.map(r => r.riskResult.score));

  // 计算统计
  const scores = analyzedRecords.map(r => r.riskResult.score);
  const avgScore = scores.reduce((a, b) => a + b, 0) / scores.length;
  const latestScore = analyzedRecords[analyzedRecords.length - 1].riskResult.score;

  return {
    patientId: records[0].patientId,
    records: analyzedRecords,
    trend,
    summary: {
      totalRecords: analyzedRecords.length,
      avgScore: Math.round(avgScore * 100) / 100,
      latestScore,
      riskLevel: assignRiskLevel(latestScore),
    },
  };
}

/**
 * 计算风险趋势
 */
function calculateTrend(scores: number[]): 'improving' | 'stable' | 'worsening' | 'insufficient_data' {
  if (scores.length < 2) {
    return 'insufficient_data';
  }

  // 取前中后三个时期的分数比较
  const n = scores.length;
  const earlyAvg = scores.slice(0, Math.ceil(n / 3)).reduce((a, b) => a + b, 0) / Math.ceil(n / 3);
  const lateAvg = scores.slice(-Math.ceil(n / 3)).reduce((a, b) => a + b, 0) / Math.ceil(n / 3);
  const diff = lateAvg - earlyAvg;

  if (diff < -0.1) return 'improving';
  if (diff > 0.1) return 'worsening';
  return 'stable';
}

/**
 * 获取趋势图标和颜色
 */
function getTrendInfo(trend: string): { icon: string; color: (str: string) => string; label: string } {
  switch (trend) {
    case 'improving':
      return { icon: '↓', color: chalk.green, label: '改善中' };
    case 'worsening':
      return { icon: '↑', color: chalk.red, label: '恶化中' };
    case 'stable':
      return { icon: '→', color: chalk.yellow, label: '稳定' };
    default:
      return { icon: '?', color: chalk.gray, label: '数据不足' };
  }
}

/**
 * CLI展示患者历史
 */
export function historyConsoleOutput(history: PatientHistory): void {
  if (history.records.length === 0) {
    console.log(chalk.yellow('\n未找到该患者的随访记录\n'));
    return;
  }

  const trendInfo = getTrendInfo(history.trend);

  console.log('\n' + chalk.bold('═'.repeat(55)));
  console.log(chalk.bold(`  患者随访历史: ${chalk.cyan(history.patientId)}`));
  console.log(chalk.bold('═'.repeat(55)));

  // 统计摘要
  console.log(`\n  ${chalk.gray('总随访次数:')} ${chalk.white(history.summary.totalRecords.toString())}`);
  console.log(`  ${chalk.gray('平均风险评分:')} ${chalk.cyan(history.summary.avgScore.toFixed(2))}`);
  console.log(`  ${chalk.gray('最近风险评分:')} ${getRiskColor(history.summary.riskLevel)(history.summary.latestScore.toFixed(2))}`);
  console.log(`  ${chalk.gray('风险等级:')} ${getRiskColor(history.summary.riskLevel)(getRiskLevelLabel(history.summary.riskLevel))}`);
  console.log(`  ${chalk.gray('趋势:')} ${trendInfo.color(`${trendInfo.icon} ${trendInfo.label}`)}`);

  console.log(chalk.bold('\n  ─── 随访详情 ───\n'));

  // 时间线展示
  history.records.forEach((record, idx) => {
    const dateStr = new Date(record.recordDate).toLocaleDateString('zh-CN');
    const levelColor = getRiskColor(record.riskResult.level);
    const levelLabel = getRiskLevelLabel(record.riskResult.level);

    console.log(levelColor(`  [${dateStr}] ${levelLabel} (${record.riskResult.score.toFixed(2)}) - ${record.callerRole}`));

    // 显示通话内容摘要
    const contentPreview = record.callContent.length > 50
      ? record.callContent.substring(0, 50) + '...'
      : record.callContent;
    console.log(`      "${contentPreview}"`);

    // 显示症状标签
    if (record.riskResult.symptoms.length > 0) {
      const symptoms = record.riskResult.symptoms.map(s => s.word).join(', ');
      console.log(`      ${chalk.gray('症状:')} ${symptoms}`);
    }

    // 显示情感分析
    const sentColor = record.riskResult.sentimentResult.label === 'negative' ? chalk.red :
                      record.riskResult.sentimentResult.label === 'positive' ? chalk.green : chalk.gray;
    console.log(`      ${chalk.gray('情感:')} ${sentColor(record.riskResult.sentimentResult.label)}`);

    if (idx < history.records.length - 1) {
      console.log();
    }
  });

  console.log(chalk.bold('\n' + '═'.repeat(55) + '\n'));
}

/**
 * 获取风险等级颜色
 */
function getRiskColor(level: string): (str: string) => string {
  switch (level) {
    case 'high': return chalk.red;
    case 'moderate': return chalk.yellow;
    case 'low': return chalk.green;
    default: return chalk.gray;
  }
}

/**
 * 获取风险等级标签
 */
function getRiskLevelLabel(level: string): string {
  switch (level) {
    case 'high': return '高风险';
    case 'moderate': return '中风险';
    case 'low': return '低风险';
    default: return '未知';
  }
}

/**
 * 生成HTML历史报告
 */
export async function historyReport(history: PatientHistory, outputDir: string): Promise<void> {
  const reportPath = path.join(outputDir, `history-${history.patientId}.html`);

  // 确保输出目录存在
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const trendInfo = getTrendInfo(history.trend);

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>随访历史 - ${history.patientId}</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
  <script src="https://cdn.jsdelivr.net/npm/echarts@5.4.3/dist/echarts.min.js"></script>
  <style>
    body { background-color: #f8f9fa; padding: 20px; }
    .history-card { max-width: 900px; margin: 0 auto; }
    .trend-improve { color: #28a745; }
    .trend-worsen { color: #dc3545; }
    .trend-stable { color: #ffc107; }
    .risk-high { color: #dc3545; }
    .risk-moderate { color: #ffc107; }
    .risk-low { color: #28a745; }
    .timeline-item { border-left: 3px solid #dee2e6; padding-left: 20px; margin-bottom: 30px; position: relative; }
    .timeline-item::before { content: ''; position: absolute; left: -8px; top: 0; width: 13px; height: 13px; border-radius: 50%; background: #dee2e6; }
    .timeline-item.high-risk::before { background: #dc3545; }
    .timeline-item.moderate-risk::before { background: #ffc107; }
    .timeline-item.low-risk::before { background: #28a745; }
    .score-badge { font-size: 1.2em; font-weight: bold; }
    .content-text { background: #fff; padding: 15px; border-radius: 8px; margin-top: 10px; }
  </style>
</head>
<body>
  <div class="container history-card">
    <div class="card shadow-sm">
      <div class="card-header bg-primary text-white">
        <h4 class="mb-0">📋 患者随访历史报告</h4>
      </div>
      <div class="card-body">
        <div class="row mb-4">
          <div class="col-md-3">
            <div class="text-center p-3 bg-light rounded">
              <div class="text-muted small">患者ID</div>
              <div class="fs-5 fw-bold">${history.patientId}</div>
            </div>
          </div>
          <div class="col-md-3">
            <div class="text-center p-3 bg-light rounded">
              <div class="text-muted small">随访次数</div>
              <div class="fs-5 fw-bold">${history.summary.totalRecords}</div>
            </div>
          </div>
          <div class="col-md-3">
            <div class="text-center p-3 bg-light rounded">
              <div class="text-muted small">最新评分</div>
              <div class="fs-5 fw-bold score-badge ${getRiskCssClass(history.summary.riskLevel)}">${history.summary.latestScore.toFixed(2)}</div>
            </div>
          </div>
          <div class="col-md-3">
            <div class="text-center p-3 bg-light rounded">
              <div class="text-muted small">趋势</div>
              <div class="fs-5 fw-bold ${getTrendCssClass(history.trend)}">${trendInfo.icon} ${trendInfo.label}</div>
            </div>
          </div>
        </div>

        <!-- 风险趋势图 -->
        <div class="card mb-4">
          <div class="card-header">
            <h5 class="mb-0">📈 风险评分趋势</h5>
          </div>
          <div class="card-body">
            <div id="trendChart" style="width: 100%; height: 250px;"></div>
          </div>
        </div>

        <!-- 随访时间线 -->
        <div class="card">
          <div class="card-header">
            <h5 class="mb-0">📅 随访详情</h5>
          </div>
          <div class="card-body">
            ${history.records.map(record => {
              const riskClass = record.riskResult.level === 'high' ? 'high-risk' :
                               record.riskResult.level === 'moderate' ? 'moderate-risk' : 'low-risk';
              return `
              <div class="timeline-item ${riskClass}">
                <div class="d-flex justify-content-between align-items-start">
                  <div>
                    <span class="badge bg-secondary me-2">${new Date(record.recordDate).toLocaleDateString('zh-CN')}</span>
                    <span class="badge ${getRiskBadgeClass(record.riskResult.level)} me-2">${getRiskLevelLabel(record.riskResult.level)}</span>
                    <span class="badge bg-info">${record.callerRole}</span>
                  </div>
                  <span class="score-badge ${getRiskCssClass(record.riskResult.level)}">${record.riskResult.score.toFixed(2)}</span>
                </div>
                <div class="content-text mt-2">
                  <p class="mb-1">${record.callContent}</p>
                  ${record.riskResult.symptoms.length > 0 ? `<div class="mt-2"><span class="text-muted small">症状:</span> ${record.riskResult.symptoms.map(s => s.word).join(', ')}</div>` : ''}
                  <div class="mt-2">
                    <span class="text-muted small">情感分析:</span>
                    <span class="${getSentimentCssClass(record.riskResult.sentimentResult.label)}">${record.riskResult.sentimentResult.label}</span>
                    ${record.riskResult.sentimentResult.keywords.length > 0 ? ` (${record.riskResult.sentimentResult.keywords.join(', ')})` : ''}
                  </div>
                </div>
              </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
      <div class="card-footer text-muted text-center">
        生成时间: ${new Date().toLocaleString('zh-CN')} | 出院随访早衰预警系统
      </div>
    </div>
  </div>

  <script>
    // 风险趋势图
    const chart = echarts.init(document.getElementById('trendChart'));
    const dates = ${JSON.stringify(history.records.map(r => r.recordDate))};
    const scores = ${JSON.stringify(history.records.map(r => r.riskResult.score))};

    const option = {
      tooltip: { trigger: 'axis' },
      xAxis: {
        type: 'category',
        data: dates,
        axisLabel: { rotate: 45 }
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: 1,
        name: '风险评分'
      },
      series: [{
        data: scores,
        type: 'line',
        smooth: true,
        lineStyle: { width: 3 },
        itemStyle: { color: '#007bff' },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(0,123,255,0.3)' },
              { offset: 1, color: 'rgba(0,123,255,0.05)' }
            ]
          }
        },
        markLine: {
          silent: true,
          lineStyle: { color: '#dc3545', type: 'dashed' },
          data: [{ yAxis: 0.7, name: '高风险阈值' }]
        }
      }],
      grid: { left: '10%', right: '5%', bottom: '15%' }
    };
    chart.setOption(option);
  </script>
</body>
</html>`;

  fs.writeFileSync(reportPath, html, 'utf8');
  info(`历史报告已生成: ${reportPath}`);
}

function getRiskCssClass(level: string): string {
  switch (level) {
    case 'high': return 'risk-high';
    case 'moderate': return 'risk-moderate';
    case 'low': return 'risk-low';
    default: return '';
  }
}

function getRiskBadgeClass(level: string): string {
  switch (level) {
    case 'high': return 'bg-danger';
    case 'moderate': return 'bg-warning text-dark';
    case 'low': return 'bg-success';
    default: return 'bg-secondary';
  }
}

function getTrendCssClass(trend: string): string {
  switch (trend) {
    case 'improving': return 'trend-improve';
    case 'worsening': return 'trend-worsen';
    case 'stable': return 'trend-stable';
    default: return '';
  }
}

function getSentimentCssClass(label: string): string {
  switch (label) {
    case 'negative': return 'text-danger';
    case 'positive': return 'text-success';
    default: return 'text-muted';
  }
}

/**
 * 主命令入口
 */
export async function history(opts: HistoryOptions): Promise<void> {
  const { inputPath, patientId, outputDir, verbose } = opts;

  if (!patientId) {
    console.error(chalk.red('\n错误: 必须指定患者ID (--patient-id)\n'));
    process.exit(1);
  }

  info('开始查询患者历史', { inputPath, patientId });

  // 加载数据
  let records: FollowupRecord[];
  try {
    const result = loadFollowupData(inputPath);
    if (result.errors.length > 0) {
      warn(`跳过 ${result.errors.length} 条无效记录`);
    }
    records = result.records;
  } catch (e: any) {
    if (isAppError(e)) {
      error(`加载数据失败: ${e.message}`);
      console.error(chalk.red(`\n错误 [${e.code}]: ${e.message}`));
    } else {
      error(`加载数据失败: ${e.message}`);
      console.error(chalk.red(`\n错误: ${e.message}`));
    }
    process.exit(1);
  }

  if (records.length === 0) {
    error('没有找到有效的随访记录');
    console.error(chalk.red('\n错误: 没有找到有效的随访记录\n'));
    process.exit(1);
  }

  if (verbose) {
    console.log(chalk.gray(`加载了 ${records.length} 条随访记录`));
    console.log(chalk.gray(`正在查询患者: ${patientId}`));
  }

  // 查找患者记录
  const patientRecords = findByPatientId(records, patientId);

  if (patientRecords.length === 0) {
    console.log(chalk.yellow(`\n未找到患者 ${patientId} 的随访记录\n`));
    info(`未找到患者 ${patientId} 的记录`);
    process.exit(0);
  }

  // 构建历史
  const history = buildHistoryTimeline(patientRecords);

  if (verbose) {
    console.log(chalk.gray(`找到 ${history.records.length} 条随访记录`));
  }

  // CLI输出
  historyConsoleOutput(history);

  // 生成HTML报告
  try {
    await historyReport(history, outputDir);
    console.log(chalk.green(`\n✓ HTML报告已生成: ${path.join(outputDir, `history-${patientId}.html`)}\n`));
  } catch (e: any) {
    warn(`生成HTML报告失败: ${e.message}`);
    console.log(chalk.yellow(`\n警告: 生成HTML报告失败 - ${e.message}\n`));
  }

  info('患者历史查询完成', { patientId, recordCount: history.records.length });
}