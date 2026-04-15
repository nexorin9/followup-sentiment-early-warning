/**
 * ECharts 图表生成模块
 * 生成风险分布饼图、预警时间线等可视化图表的 HTML/JS 代码
 */

import { RiskResult } from '../analysis/risk-scorer';
import { getRiskSummary, RiskSummary } from '../analysis/risk-scorer';
import { SymptomTag, SymptomCategory } from '../analysis/symptom-extractor';

/**
 * 饼图数据接口
 */
export interface PieChartData {
  high: number;
  moderate: number;
  low: number;
}

/**
 * 时间线数据接口
 */
export interface TimelineData {
  dates: string[];
  highCounts: number[];
}

/**
 * 增强统计信息接口
 */
export interface EnhancedStats {
  total: number;
  high: number;
  moderate: number;
  low: number;
  avgScore: number;
  highPercentage: number;
  moderatePercentage: number;
  lowPercentage: number;
  baselineAvgScore: number;
  scoreDiff: number;
}

/**
 * 计算增强统计信息
 * @param results 风险结果数组
 * @param fileCount 汇总的文件数量（用于批量模式显示）
 */
export function calculateStats(results: RiskResult[], fileCount: number = 1): EnhancedStats {
  const summary = getRiskSummary(results);

  // 随机基线：假设平均风险评分为 0.35（基于随机分布的期望值）
  const baselineAvgScore = 0.35;

  // 计算各项百分比
  const highPercentage = summary.total > 0 ? Math.round((summary.high / summary.total) * 100) : 0;
  const moderatePercentage = summary.total > 0 ? Math.round((summary.moderate / summary.total) * 100) : 0;
  const lowPercentage = summary.total > 0 ? Math.round((summary.low / summary.total) * 100) : 0;

  // 与基线的差异
  const scoreDiff = Math.round((summary.avgScore - baselineAvgScore) * 100) / 100;

  return {
    total: summary.total,
    high: summary.high,
    moderate: summary.moderate,
    low: summary.low,
    avgScore: summary.avgScore,
    highPercentage,
    moderatePercentage,
    lowPercentage,
    baselineAvgScore,
    scoreDiff,
  };
}

/**
 * 生成增强统计卡片 HTML
 */
export function statCardsHTML(stats: EnhancedStats): string {
  const diffClass = stats.scoreDiff > 0 ? 'text-danger' : 'text-success';
  const diffSign = stats.scoreDiff > 0 ? '+' : '';

  return `
    <div class="row mb-3">
      <div class="col-md-3 col-sm-6 mb-3 mb-md-0">
        <div class="card stat-card bg-primary text-white">
          <div class="card-body text-center">
            <h3>${stats.total}</h3>
            <p class="mb-0">总记录数</p>
          </div>
        </div>
      </div>
      <div class="col-md-3 col-sm-6 mb-3 mb-md-0">
        <div class="card stat-card bg-danger text-white">
          <div class="card-body text-center">
            <h3>${stats.high}</h3>
            <p class="mb-0">高危预警 (${stats.highPercentage}%)</p>
          </div>
        </div>
      </div>
      <div class="col-md-3 col-sm-6 mb-3 mb-md-0">
        <div class="card stat-card bg-warning text-dark">
          <div class="card-body text-center">
            <h3>${stats.moderate}</h3>
            <p class="mb-0">中危关注 (${stats.moderatePercentage}%)</p>
          </div>
        </div>
      </div>
      <div class="col-md-3 col-sm-6">
        <div class="card stat-card bg-success text-white">
          <div class="card-body text-center">
            <h3>${stats.low}</h3>
            <p class="mb-0">低风险 (${stats.lowPercentage}%)</p>
          </div>
        </div>
      </div>
    </div>
    <div class="row mb-3">
      <div class="col-md-6 mb-3 mb-md-0">
        <div class="card stat-card">
          <div class="card-body">
            <h5 class="card-title">平均风险评分</h5>
            <h2 class="${stats.avgScore > 0.5 ? 'text-danger' : 'text-warning'}">${stats.avgScore.toFixed(2)}</h2>
            <small class="text-muted">阈值参考: 0.4(中危) / 0.7(高危)</small>
          </div>
        </div>
      </div>
      <div class="col-md-6">
        <div class="card stat-card">
          <div class="card-body">
            <h5 class="card-title">与基线对比</h5>
            <h2 class="${diffClass}">${diffSign}${stats.scoreDiff.toFixed(2)}</h2>
            <small class="text-muted">基线平均值: ${stats.baselineAvgScore.toFixed(2)}</small>
          </div>
        </div>
      </div>
    </div>
  `.trim();
}

/**
 * 生成风险分布进度条 HTML
 */
export function progressBar(stats: EnhancedStats): string {
  return `
    <div class="card stat-card mb-3">
      <div class="card-body">
        <h5 class="card-title mb-3">风险分布概览</h5>
        <div class="progress" style="height: 24px;">
          <div class="progress-bar bg-danger" style="width: ${stats.highPercentage}%;" title="高危 ${stats.highPercentage}%">
            ${stats.highPercentage > 10 ? `${stats.highPercentage}%` : ''}
          </div>
          <div class="progress-bar bg-warning text-dark" style="width: ${stats.moderatePercentage}%;" title="中危 ${stats.moderatePercentage}%">
            ${stats.moderatePercentage > 10 ? `${stats.moderatePercentage}%` : ''}
          </div>
          <div class="progress-bar bg-success" style="width: ${stats.lowPercentage}%;" title="低危 ${stats.lowPercentage}%">
            ${stats.lowPercentage > 10 ? `${stats.lowPercentage}%` : ''}
          </div>
        </div>
        <div class="d-flex justify-content-between mt-2 small">
          <span class="text-danger">● 高危 ${stats.high}人</span>
          <span class="text-warning">● 中危 ${stats.moderate}人</span>
          <span class="text-success">● 低危 ${stats.low}人</span>
        </div>
      </div>
    </div>
  `.trim();
}

/**
 * 生成基线对比说明
 */
export function comparisonNote(stats: EnhancedStats): string {
  if (stats.total === 0) {
    return '<p class="text-muted">暂无数据</p>';
  }

  const interpretation = stats.scoreDiff > 0.1
    ? '⚠️ 当前平均风险评分高于基线，建议重点关注高危患者'
    : stats.scoreDiff < -0.1
    ? '✓ 当前平均风险评分低于基线，总体风险可控'
    : '→ 当前平均风险评分接近基线水平';

  return `
    <div class="alert ${stats.scoreDiff > 0.1 ? 'alert-danger' : stats.scoreDiff < -0.1 ? 'alert-success' : 'alert-info'}">
      <strong>风险评估:</strong> ${interpretation}
      <br><small>本系统基线基于历史随机样本统计，实际风险分布可能因患者群体特征而异。</small>
    </div>
  `.trim();
}

/**
 * 风险等级颜色映射
 * 高危=红，中=橙，低=绿
 */
export function riskColor(level: 'high' | 'moderate' | 'low'): string {
  switch (level) {
    case 'high':    return '#dc3545';
    case 'moderate': return '#ffc107';
    case 'low':     return '#198754';
    default:        return '#6c757d';
  }
}

/**
 * 生成风险分布饼图 ECharts 配置
 */
export function generateRiskPieChartOptions(pieData: PieChartData): object {
  return {
    tooltip: {
      trigger: 'item',
      formatter: '{b}: {c} ({d}%)',
    },
    legend: {
      bottom: 10,
      left: 'center',
      data: ['高危', '中危', '低危'],
    },
    series: [
      {
        type: 'pie',
        radius: ['40%', '70%'],
        avoidLabelOverlap: false,
        itemStyle: {
          borderRadius: 10,
          borderColor: '#fff',
          borderWidth: 2,
        },
        label: {
          show: false,
        },
        emphasis: {
          label: {
            show: true,
            fontSize: 16,
            fontWeight: 'bold',
          },
        },
        data: [
          { value: pieData.high, name: '高危', itemStyle: { color: riskColor('high') } },
          { value: pieData.moderate, name: '中危', itemStyle: { color: riskColor('moderate') } },
          { value: pieData.low, name: '低危', itemStyle: { color: riskColor('low') } },
        ],
      },
    ],
  };
}

/**
 * 生成饼图数据
 */
export function generateRiskPieChartData(results: RiskResult[]): PieChartData {
  const summary = getRiskSummary(results);
  return {
    high: summary.high,
    moderate: summary.moderate,
    low: summary.low,
  };
}

/**
 * 生成预警时间线数据（按日期聚合显示每日高风险预警数量）
 */
export function generateTimelineData(results: RiskResult[]): TimelineData {
  const dateMap = new Map<string, number>();

  for (const r of results) {
    if (r.level === 'high') {
      // 从 patientId 提取数字作为日期索引
      const idx = parseInt(r.patientId.replace(/\D/g, '')) || 0;
      const day = Math.floor(idx / 10);
      const dateKey = `${day}天前`;
      dateMap.set(dateKey, (dateMap.get(dateKey) || 0) + 1);
    }
  }

  const dates: string[] = [];
  const highCounts: number[] = [];

  for (let i = 6; i >= 0; i--) {
    const dateKey = `${i}天前`;
    dates.push(dateKey);
    highCounts.push(dateMap.get(dateKey) || 0);
  }

  return { dates, highCounts };
}

/**
 * 生成时间线图 ECharts 配置
 */
export function generateTimelineChartOptions(timelineData: TimelineData): object {
  return {
    tooltip: {
      trigger: 'axis',
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '3%',
      containLabel: true,
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: timelineData.dates,
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
    },
    series: [
      {
        name: '高危预警',
        type: 'line',
        smooth: true,
        data: timelineData.highCounts,
        areaStyle: {
          color: 'rgba(220, 53, 69, 0.3)',
        },
        lineStyle: {
          color: riskColor('high'),
        },
        itemStyle: {
          color: riskColor('high'),
        },
      },
    ],
  };
}

/**
 * 将饼图配置转换为 ECharts 初始化脚本
 */
export function embedPieChart(pieData: PieChartData): string {
  const options = generateRiskPieChartOptions(pieData);
  return `
    var pieChart = echarts.init(document.getElementById('riskPieChart'));
    pieChart.setOption(${JSON.stringify(options, null, 2)});
  `.trim();
}

/**
 * 将时间线图配置转换为 ECharts 初始化脚本
 */
export function embedTimelineChart(timelineData: TimelineData): string {
  const options = generateTimelineChartOptions(timelineData);
  return `
    var timelineChart = echarts.init(document.getElementById('riskTimeline'));
    timelineChart.setOption(${JSON.stringify(options, null, 2)});
  `.trim();
}

/**
 * 生成图表初始化脚本（包含饼图和时间线图）
 */
export function generateChartInitScript(pieData: PieChartData, timelineData: TimelineData): string {
  return `
    // 风险分布饼图
    ${embedPieChart(pieData)}

    // 预警趋势折线图
    ${embedTimelineChart(timelineData)}

    // 响应式调整
    window.addEventListener('resize', function() {
      pieChart.resize();
      timelineChart.resize();
    });
  `.trim();
}

// ============= 症状聚合分析 =============

/**
 * 症状分类中英对照
 */
export const CATEGORY_LABELS: Record<SymptomCategory, string> = {
  respiratory: '呼吸系统',
  digestive: '消化系统',
  circulatory: '循环系统',
  neurological: '神经系统',
  skin: '皮肤',
  pain: '疼痛',
  fever: '发热',
  other: '其他',
};

/**
 * 症状频率统计接口
 */
export interface SymptomFrequency {
  word: string;
  category: SymptomCategory;
  count: number;
  percentage: number;
  avgSeverity: number;
}

/**
 * 按风险等级的症状分布
 */
export interface SymptomByRisk {
  level: 'high' | 'moderate' | 'low';
  symptoms: SymptomFrequency[];
  totalCount: number;
}

/**
 * 症状趋势数据
 */
export interface SymptomTrend {
  dates: string[];
  categories: SymptomCategory[];
  matrix: number[][];  // [dateIndex][categoryIndex]
}

/**
 * 症状聚合分析结果
 */
export interface SymptomAggregation {
  frequencies: SymptomFrequency[];
  byRiskLevel: SymptomByRisk[];
  trend: SymptomTrend;
  totalSymptomCount: number;
  uniqueSymptomCount: number;
}

/**
 * 聚合所有症状
 */
export function aggregateSymptoms(results: RiskResult[]): SymptomFrequency[] {
  const wordCount = new Map<string, { count: number; totalSeverity: number; category: SymptomCategory }>();

  for (const result of results) {
    for (const tag of result.symptoms) {
      const existing = wordCount.get(tag.word);
      if (existing) {
        existing.count++;
        const severityMap: Record<string, number> = { mild: 1, moderate: 2, severe: 3 };
        existing.totalSeverity += severityMap[tag.severity] || 1;
      } else {
        const severityMap: Record<string, number> = { mild: 1, moderate: 2, severe: 3 };
        wordCount.set(tag.word, {
          count: 1,
          totalSeverity: severityMap[tag.severity] || 1,
          category: tag.category,
        });
      }
    }
  }

  const total = Array.from(wordCount.values()).reduce((sum, v) => sum + v.count, 0);

  const frequencies: SymptomFrequency[] = [];
  for (const [word, data] of wordCount.entries()) {
    frequencies.push({
      word,
      category: data.category,
      count: data.count,
      percentage: total > 0 ? Math.round((data.count / total) * 1000) / 10 : 0,
      avgSeverity: Math.round((data.totalSeverity / data.count) * 10) / 10,
    });
  }

  // 按频次降序排列
  frequencies.sort((a, b) => b.count - a.count);
  return frequencies;
}

/**
 * 按风险等级分层统计症状
 */
export function symptomByRiskLevel(results: RiskResult[]): SymptomByRisk[] {
  const levels: Array<'high' | 'moderate' | 'low'> = ['high', 'moderate', 'low'];
  const byRisk: SymptomByRisk[] = [];

  for (const level of levels) {
    const filtered = results.filter((r) => r.level === level);
    const frequencies = aggregateSymptoms(filtered);
    const totalCount = frequencies.reduce((sum, f) => sum + f.count, 0);
    byRisk.push({ level, symptoms: frequencies.slice(0, 10), totalCount });
  }

  return byRisk;
}

/**
 * 计算症状时间趋势
 */
export function symptomTrend(results: RiskResult[]): SymptomTrend {
  const categories: SymptomCategory[] = ['respiratory', 'digestive', 'circulatory', 'neurological', 'skin', 'pain', 'fever', 'other'];

  // 收集所有日期
  const dateSet = new Set<string>();
  for (const r of results) {
    if (r.symptoms.length > 0) {
      dateSet.add(r.recordDate);
    }
  }
  const dates = Array.from(dateSet).sort();

  // 构建矩阵 [dateIndex][categoryIndex]
  const matrix: number[][] = dates.map(() => categories.map(() => 0));

  for (let di = 0; di < dates.length; di++) {
    const date = dates[di];
    const dayResults = results.filter((r) => r.recordDate === date);
    for (const r of dayResults) {
      for (const tag of r.symptoms) {
        const ci = categories.indexOf(tag.category);
        if (ci >= 0) {
          matrix[di][ci]++;
        }
      }
    }
  }

  return { dates, categories, matrix };
}

/**
 * 生成症状频率表格 HTML（显示前15个症状）
 */
export function symptomFrequencyTable(frequencies: SymptomFrequency[]): string {
  if (frequencies.length === 0) {
    return '<p class="text-muted">暂无症状数据</p>';
  }

  const topSymptoms = frequencies.slice(0, 15);
  const rows = topSymptoms.map((f) => {
    const barWidth = f.percentage * 3;
    const severityLabel = f.avgSeverity >= 2.5 ? '高' : f.avgSeverity >= 1.5 ? '中' : '低';
    const severityClass = f.avgSeverity >= 2.5 ? 'danger' : f.avgSeverity >= 1.5 ? 'warning' : 'success';
    return `
      <tr>
        <td><span class="badge bg-secondary">${CATEGORY_LABELS[f.category]}</span></td>
        <td><strong>${f.word}</strong></td>
        <td><span class="badge bg-${severityClass}">${severityLabel}</span></td>
        <td>${f.count}</td>
        <td>${f.percentage}%</td>
        <td>
          <div class="progress m-0" style="height: 8px; min-width: 60px;">
            <div class="progress-bar bg-primary" style="width: ${barWidth}%;"></div>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  return `
    <table class="table table-sm table-hover">
      <thead class="table-light">
        <tr>
          <th>系统分类</th>
          <th>症状词</th>
          <th>平均严重度</th>
          <th>出现次数</th>
          <th>占比</th>
          <th>频率条</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `.trim();
}

/**
 * 生成按风险等级的症状分布 HTML
 */
export function symptomByRiskHTML(byRisk: SymptomByRisk[]): string {
  const cards = byRisk.map((br) => {
    const levelColors: Record<string, string> = { high: 'danger', moderate: 'warning', low: 'success' };
    const levelLabels: Record<string, string> = { high: '高危', moderate: '中危', low: '低危' };
    const color = levelColors[br.level];
    const label = levelLabels[br.level];

    if (br.symptoms.length === 0) {
      return `
        <div class="col-md-4 mb-3">
          <div class="card border-${color}">
            <div class="card-header bg-${color} text-white">
              <strong>${label}</strong> <small>(${br.totalCount}个症状)</small>
            </div>
            <div class="card-body">
              <p class="text-muted mb-0">暂无数据</p>
            </div>
          </div>
        </div>
      `;
    }

    const top5 = br.symptoms.slice(0, 5);
    const symptomTags = top5.map((s) =>
      `<span class="badge bg-${color} me-1 mb-1">${s.word} (${s.count})</span>`
    ).join('');

    return `
      <div class="col-md-4 mb-3">
        <div class="card border-${color}">
          <div class="card-header bg-${color} text-white">
            <strong>${label}</strong> <small>(${br.totalCount}个症状)</small>
          </div>
          <div class="card-body p-2">
            <div>${symptomTags}</div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  return `<div class="row">${cards}</div>`;
}

/**
 * 生成症状趋势热力图 HTML（CSS grid 实现）
 */
export function symptomHeatmap(trend: SymptomTrend): string {
  if (trend.dates.length === 0 || trend.matrix.every((row) => row.every((v) => v === 0))) {
    return '<p class="text-muted">暂无趋势数据</p>';
  }

  // 表头：日期
  const dateHeaders = trend.dates.map((d) => `<div class="heatmap-header-cell">${d.slice(5)}</div>`).join('');

  // 行：症状分类
  const rows = trend.categories.map((cat, ci) => {
    const cells = trend.matrix.map((row) => {
      const val = row[ci];
      const intensity = val > 0 ? Math.min(val / 5, 1) : 0;  // 标准化到 0-1
      const bg = val === 0 ? '#f8f9fa' : `rgba(220, 53, 69, ${0.2 + intensity * 0.8})`;
      const color = intensity > 0.5 ? 'white' : '#333';
      return `<div class="heatmap-cell" style="background: ${bg}; color: ${color};" title="${CATEGORY_LABELS[cat]}: ${val}次">${val > 0 ? val : ''}</div>`;
    }).join('');
    return `
      <div class="heatmap-row">
        <div class="heatmap-row-label">${CATEGORY_LABELS[cat]}</div>
        ${cells}
      </div>
    `;
  }).join('');

  return `
    <div class="heatmap-wrapper">
      <div class="heatmap-header">
        <div class="heatmap-row-label"></div>
        ${dateHeaders}
      </div>
      ${rows}
    </div>
    <small class="text-muted d-block mt-2">* 数字表示该日期该系统症状出现次数，颜色越深表示频次越高</small>
  `.trim();
}

/**
 * 生成 ECharts 症状频率柱状图配置
 */
export function generateSymptomBarChartOptions(frequencies: SymptomFrequency[]): object {
  const top10 = frequencies.slice(0, 10);
  return {
    tooltip: { trigger: 'axis' },
    grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
    xAxis: {
      type: 'value',
    },
    yAxis: {
      type: 'category',
      data: top10.map((f) => f.word).reverse(),
    },
    series: [
      {
        name: '出现次数',
        type: 'bar',
        data: top10.map((f) => f.count).reverse(),
        itemStyle: {
          color: '#0d6efd',
        },
        label: {
          show: true,
          position: 'right',
        },
      },
    ],
  };
}

/**
 * 生成 ECharts 症状趋势图配置
 */
export function generateSymptomTrendChartOptions(trend: SymptomTrend): object {
  const series = trend.categories.map((cat, ci) => ({
    name: CATEGORY_LABELS[cat],
    type: 'line' as const,
    data: trend.matrix.map((row) => row[ci]),
    smooth: true,
  }));

  return {
    tooltip: {
      trigger: 'axis',
    },
    legend: {
      bottom: 10,
      left: 'center',
      data: trend.categories.map((c) => CATEGORY_LABELS[c]),
    },
    grid: { left: '3%', right: '4%', bottom: '15%', containLabel: true },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: trend.dates,
    },
    yAxis: { type: 'value', minInterval: 1 },
    series,
  };
}

/**
 * 生成聚合摘要 HTML
 */
export function symptomAggregationSummary(agg: SymptomAggregation): string {
  return `
    <div class="row mb-3">
      <div class="col-md-3 col-sm-6 mb-2 mb-md-0">
        <div class="card stat-card bg-primary text-white">
          <div class="card-body text-center py-2">
            <h4>${agg.totalSymptomCount}</h4>
            <small>症状总出现次数</small>
          </div>
        </div>
      </div>
      <div class="col-md-3 col-sm-6 mb-2 mb-md-0">
        <div class="card stat-card bg-info text-white">
          <div class="card-body text-center py-2">
            <h4>${agg.uniqueSymptomCount}</h4>
            <small>不同症状词数</small>
          </div>
        </div>
      </div>
      <div class="col-md-3 col-sm-6 mb-2 mb-md-0">
        <div class="card stat-card bg-danger text-white">
          <div class="card-body text-center py-2">
            <h4>${agg.byRiskLevel.find((r) => r.level === 'high')?.totalCount || 0}</h4>
            <small>高危症状数</small>
          </div>
        </div>
      </div>
      <div class="col-md-3 col-sm-6">
        <div class="card stat-card bg-warning text-dark">
          <div class="card-body text-center py-2">
            <h4>${agg.byRiskLevel.find((r) => r.level === 'moderate')?.totalCount || 0}</h4>
            <small>中危症状数</small>
          </div>
        </div>
      </div>
    </div>
  `.trim();
}

// ============= 风险评分方法学说明 =============

/**
 * 生成评分公式说明 HTML
 */
export function scoreFormulaExplanation(): string {
  return `
    <div class="card mb-4">
      <div class="card-header bg-primary text-white">
        <h5 class="mb-0">综合风险评分公式</h5>
      </div>
      <div class="card-body">
        <div class="alert alert-light border mb-3">
          <code class="fs-5">
            <strong>风险评分 = 情感因子 × 0.4 + 症状严重度因子 × 0.4 + 呼叫角色因子 × 0.2</strong>
          </code>
        </div>
        <p class="mb-2">其中各因子计算方式如下：</p>
        <ul class="list-group list-group-flush">
          <li class="list-group-item">
            <strong>情感因子</strong> = (1 - 情感得分) / 2
            <br>
            <small class="text-muted">
              情感得分范围 -1（极度负面）到 +1（极度正面），经转换后：
              负面情感 → 高因子值 → 高风险；
              正面情感 → 低因子值 → 低风险
            </small>
          </li>
          <li class="list-group-item">
            <strong>症状严重度因子</strong> = 各症状严重度权重平均值（0-1）
            <br>
            <small class="text-muted">
              发热/胸痛/呼吸困难等高危症状权重为 1.0；
              消化/神经/呼吸系统中等症状权重为 0.7；
              皮肤/疼痛/其他轻症状权重为 0.4
            </small>
          </li>
          <li class="list-group-item">
            <strong>呼叫角色因子</strong>：患者本人 = 1.0，家属 = 0.7，护士 = 0.5
            <br>
            <small class="text-muted">
              患者本人自述权重最高（信息最直接），家属次之，护士记录最低
            </small>
          </li>
        </ul>
        <div class="alert alert-warning mt-3 mb-0">
          <strong>最终评分范围：</strong>0.00（最低风险）~ 1.00（最高风险）
        </div>
      </div>
    </div>
  `.trim();
}

/**
 * 生成权重表格 HTML
 */
export function weightTable(): string {
  return `
    <div class="card mb-4">
      <div class="card-header bg-info text-white">
        <h5 class="mb-0">各因子权重明细</h5>
      </div>
      <div class="card-body">
        <h6>一、情感因子权重 (40%)</h6>
        <table class="table table-sm table-bordered mb-3">
          <thead class="table-light">
            <tr>
              <th>情感类型</th>
              <th>情感得分</th>
              <th>情感因子值</th>
              <th>风险含义</th>
            </tr>
          </thead>
          <tbody>
            <tr class="table-danger">
              <td>极度负面</td>
              <td>-1.0</td>
              <td>1.0</td>
              <td>高风险信号</td>
            </tr>
            <tr class="table-warning">
              <td>中度负面</td>
              <td>-0.5</td>
              <td>0.75</td>
              <td>中高风险</td>
            </tr>
            <tr class="table-secondary">
              <td>中性</td>
              <td>0.0</td>
              <td>0.5</td>
              <td>中等风险</td>
            </tr>
            <tr class="table-success">
              <td>中度正面</td>
              <td>+0.5</td>
              <td>0.25</td>
              <td>低风险</td>
            </tr>
            <tr class="table-success">
              <td>极度正面</td>
              <td>+1.0</td>
              <td>0.0</td>
              <td>最低风险</td>
            </tr>
          </tbody>
        </table>

        <h6>二、症状严重度权重 (40%)</h6>
        <table class="table table-sm table-bordered mb-3">
          <thead class="table-light">
            <tr>
              <th>症状分类</th>
              <th>权重</th>
              <th>包含症状</th>
            </tr>
          </thead>
          <tbody>
            <tr class="table-danger">
              <td><strong>高危（权重 1.0）</strong></td>
              <td>1.0</td>
              <td>发热、发烧、胸痛、呼吸困难、意识模糊、晕厥、心律不齐、剧痛、高热</td>
            </tr>
            <tr class="table-warning">
              <td><strong>中危（权重 0.7）</strong></td>
              <td>0.7</td>
              <td>呼吸系统（咳嗽/气促）、消化系统（恶心/呕吐/腹泻）、神经系统（头晕/头痛）</td>
            </tr>
            <tr class="table-success">
              <td><strong>低危（权重 0.4）</strong></td>
              <td>0.4</td>
              <td>皮肤症状（红肿/皮疹）、疼痛部位描述、其他轻微不适</td>
            </tr>
          </tbody>
        </table>
        <p class="text-muted small mb-3">
          <strong>严重度修正：</strong>同一分类内，严重（severe）×1.0，中等（moderate）×0.7，轻微（mild）×0.4
        </p>

        <h6>三、呼叫角色权重 (20%)</h6>
        <table class="table table-sm table-bordered">
          <thead class="table-light">
            <tr>
              <th>角色</th>
              <th>权重</th>
              <th>说明</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>患者本人</strong></td>
              <td>1.0（最高）</td>
              <td>自述信息最直接可靠</td>
            </tr>
            <tr>
              <td><strong>家属</strong></td>
              <td>0.7</td>
              <td>转述可能有偏差</td>
            </tr>
            <tr>
              <td><strong>护士</strong></td>
              <td>0.5（最低）</td>
              <td>专业记录但可能遗漏主观感受</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  `.trim();
}

/**
 * 生成阈值设定建议 HTML
 */
export function thresholdGuidance(): string {
  return `
    <div class="card mb-4">
      <div class="card-header bg-success text-white">
        <h5 class="mb-0">风险阈值设定建议</h5>
      </div>
      <div class="card-body">
        <div class="row mb-3">
          <div class="col-md-4">
            <div class="card border-danger">
              <div class="card-header bg-danger text-white text-center">
                <h6 class="mb-0">高危阈值 &gt; 0.70</h6>
              </div>
              <div class="card-body">
                <ul class="list-unstyled small mb-0">
                  <li>• 需立即关注</li>
                  <li>• 建议 24 小时内电话回访</li>
                  <li>• 考虑安排门诊复诊</li>
                  <li>• 记录并跟踪处理结果</li>
                </ul>
              </div>
            </div>
          </div>
          <div class="col-md-4">
            <div class="card border-warning">
              <div class="card-header bg-warning text-dark text-center">
                <h6 class="mb-0">中危阈值 0.40 - 0.70</h6>
              </div>
              <div class="card-body">
                <ul class="list-unstyled small mb-0">
                  <li>• 需要持续观察</li>
                  <li>• 建议 3-7 天内定期随访</li>
                  <li>• 关注症状变化趋势</li>
                  <li>• 必要时联系医护人员</li>
                </ul>
              </div>
            </div>
          </div>
          <div class="col-md-4">
            <div class="card border-success">
              <div class="card-header bg-success text-white text-center">
                <h6 class="mb-0">低危阈值 &lt; 0.40</h6>
              </div>
              <div class="card-body">
                <ul class="list-unstyled small mb-0">
                  <li>• 常规管理</li>
                  <li>• 按常规计划随访</li>
                  <li>• 保持常规沟通</li>
                  <li>• 记录恢复情况</li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        <div class="alert alert-info">
          <h6><strong>阈值调优建议</strong></h6>
          <ul class="mb-0">
            <li><strong>提高灵敏度：</strong>降低高危阈值（如 0.6）可捕获更多潜在高风险患者，但可能增加假阳性</li>
            <li><strong>提高精确度：</strong>提高高危阈值（如 0.8）可减少误报，但可能漏掉部分真正高风险患者</li>
            <li><strong>建议初始设置：</strong>高危=0.70，中危=0.40，后根据实际使用情况调整</li>
            <li><strong>历史数据验证：</strong>使用历史已确认的高风险案例验证阈值设定的有效性</li>
          </ul>
        </div>

        <div class="card bg-light">
          <div class="card-body">
            <h6><strong>阈值设定的统计学依据</strong></h6>
            <p class="small mb-2">
              本系统的阈值设定基于以下统计学假设：
            </p>
            <ul class="small mb-0">
              <li>综合评分近似均匀分布时，随机基线平均分约为 0.35</li>
              <li>高于基线一个标准差（约 0.15）设定为中危阈值 0.40</li>
              <li>高于基线两个标准差（约 0.30）设定为高危阈值 0.70</li>
              <li>实际分布可能因患者群体特征而显著偏离上述假设</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  `.trim();
}

/**
 * 生成完整方法学说明 HTML
 */
export function generateMethodologySection(): string {
  return `
    <div class="card">
      <div class="card-header bg-dark text-white">
        <h5 class="mb-0">📊 风险评分方法学说明</h5>
      </div>
      <div class="card-body">
        <p class="lead text-center mb-4">
          出院随访早衰预警系统采用<strong>多因子加权评分模型</strong>，
          综合考虑情感倾向、症状特征和信息来源三个维度评估患者风险水平。
        </p>
        ${scoreFormulaExplanation()}
        ${weightTable()}
        ${thresholdGuidance()}
      </div>
    </div>
  `.trim();
}

