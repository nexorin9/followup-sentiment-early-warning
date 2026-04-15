/**
 * 预警详情表格渲染模块
 * 生成预警列表表格 HTML，包含分页、风险标签、症状标签格式化等功能
 */

import { RiskResult, RiskLevel } from '../analysis/risk-scorer';
import { SymptomTag } from '../analysis/symptom-extractor';

/**
 * 呼叫角色权重转文本
 */
function callerRoleText(role: 'patient' | 'family' | 'nurse'): string {
  switch (role) {
    case 'patient': return '本人';
    case 'family':  return '家属';
    case 'nurse':    return '护士';
    default:         return '未知';
  }
}

/**
 * 呼叫角色权重值转文本
 */
export function callerRoleFromWeight(weight: number): string {
  if (weight >= 0.9) return '本人';
  if (weight >= 0.6) return '家属';
  return '护士';
}

/**
 * 生成 Bootstrap 风险等级标签
 * @param level 风险等级
 * @returns Bootstrap badge HTML
 */
export function riskBadge(level: RiskLevel | string): string {
  switch (level) {
    case 'high':
      return '<span class="badge bg-danger">高危</span>';
    case 'moderate':
      return '<span class="badge bg-warning text-dark">中危</span>';
    case 'low':
      return '<span class="badge bg-success">低危</span>';
    default:
      return '<span class="badge bg-secondary">未知</span>';
  }
}

/**
 * 格式化症状标签为 HTML
 * @param symptoms 症状标签数组
 * @returns HTML 字符串
 */
export function symptomTagsCell(symptoms: SymptomTag[]): string {
  if (!symptoms || symptoms.length === 0) {
    return '<span class="text-muted">-</span>';
  }

  const badges = symptoms.map(s => {
    const severityClass = s.severity === 'severe' ? 'bg-danger' :
                          s.severity === 'moderate' ? 'bg-warning text-dark' :
                          'bg-secondary';
    return `<span class="badge ${severityClass} me-1">${escapeHtml(s.word)}</span>`;
  });

  return badges.join('');
}

/**
 * HTML 转义，防止 XSS
 */
function escapeHtml(text: string): string {
  const map: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  };
  return text.replace(/[&<>"']/g, m => map[m]);
}

/**
 * 单条预警结果的表格行数据接口
 */
export interface WarningTableRow {
  patientId: string;
  level: RiskLevel | string;
  score: number;
  symptoms: SymptomTag[];
  callerRole: string;
  factors: {
    sentimentScore: number;
    symptomSeverity: number;
    symptomCount: number;
    callerRole: number;
  };
  sentimentResult: {
    label: string;
    score: number;
    keywords: string[];
  };
}

/**
 * 构建单条预警的表格行 HTML
 * @param row 预警表格行数据
 * @returns HTML 字符串
 */
export function buildWarningTableRows(row: WarningTableRow): string {
  const levelClass = row.level === 'high' ? 'table-danger' :
                     row.level === 'moderate' ? 'table-warning' : '';

  return `
    <tr class="${levelClass}" data-patient-id="${escapeHtml(row.patientId)}">
      <td><strong>${escapeHtml(row.patientId)}</strong></td>
      <td>${riskBadge(row.level)}</td>
      <td>${row.score.toFixed(2)}</td>
      <td>${symptomTagsCell(row.symptoms)}</td>
      <td>${escapeHtml(row.callerRole)}</td>
      <td>
        <button class="btn btn-sm btn-outline-primary" onclick="showDetail('${escapeHtml(row.patientId)}')">
          详情
        </button>
      </td>
    </tr>
  `.trim();
}

/**
 * 将 RiskResult 数组转换为 WarningTableRow 数组
 */
export function convertToTableRows(results: RiskResult[]): WarningTableRow[] {
  return results.map(r => ({
    patientId: r.patientId,
    level: r.level,
    score: r.score,
    symptoms: r.symptoms,
    callerRole: callerRoleText(r.callerRole),
    factors: {
      sentimentScore: r.factors.sentimentScore,
      symptomSeverity: r.factors.symptomSeverity,
      symptomCount: r.factors.symptomCount,
      callerRole: r.factors.callerRole,
    },
    sentimentResult: {
      label: r.sentimentResult.label,
      score: r.sentimentResult.score,
      keywords: r.sentimentResult.keywords || [],
    },
  }));
}

/**
 * 生成分页导航 HTML
 * @param currentPage 当前页码（从 1 开始）
 * @param totalPages 总页数
 * @returns HTML 字符串
 */
export function pagination(currentPage: number, totalPages: number): string {
  if (totalPages <= 1) return '';

  const pages: string[] = [];

  // 上一页按钮
  if (currentPage > 1) {
    pages.push(`<li class="page-item"><a class="page-link" href="#" onclick="goToPage(${currentPage - 1}); return false;">上一页</a></li>`);
  } else {
    pages.push(`<li class="page-item disabled"><span class="page-link">上一页</span></li>`);
  }

  // 页码按钮（最多显示 5 个）
  const maxVisible = 5;
  let startPage = Math.max(1, currentPage - Math.floor(maxVisible / 2));
  let endPage = Math.min(totalPages, startPage + maxVisible - 1);

  if (endPage - startPage + 1 < maxVisible) {
    startPage = Math.max(1, endPage - maxVisible + 1);
  }

  if (startPage > 1) {
    pages.push(`<li class="page-item"><a class="page-link" href="#" onclick="goToPage(1); return false;">1</a></li>`);
    if (startPage > 2) {
      pages.push(`<li class="page-item disabled"><span class="page-link">...</span></li>`);
    }
  }

  for (let i = startPage; i <= endPage; i++) {
    if (i === currentPage) {
      pages.push(`<li class="page-item active"><span class="page-link">${i}</span></li>`);
    } else {
      pages.push(`<li class="page-item"><a class="page-link" href="#" onclick="goToPage(${i}); return false;">${i}</a></li>`);
    }
  }

  if (endPage < totalPages) {
    if (endPage < totalPages - 1) {
      pages.push(`<li class="page-item disabled"><span class="page-link">...</span></li>`);
    }
    pages.push(`<li class="page-item"><a class="page-link" href="#" onclick="goToPage(${totalPages}); return false;">${totalPages}</a></li>`);
  }

  // 下一页按钮
  if (currentPage < totalPages) {
    pages.push(`<li class="page-item"><a class="page-link" href="#" onclick="goToPage(${currentPage + 1}); return false;">下一页</a></li>`);
  } else {
    pages.push(`<li class="page-item disabled"><span class="page-link">下一页</span></li>`);
  }

  return `
    <nav aria-label="预警列表分页">
      <ul class="pagination justify-content-center flex-wrap">
        ${pages.join('')}
      </ul>
    </nav>
  `.trim();
}

/**
 * 生成分页后的表格 HTML
 * @param rows 预警表格行数据数组
 * @param currentPage 当前页码（从 1 开始）
 * @param pageSize 每页记录数
 * @returns 包含表格和分页导航的完整 HTML
 */
export function buildPaginatedTable(rows: WarningTableRow[], currentPage: number = 1, pageSize: number = 20): {
  tableHtml: string;
  paginationHtml: string;
  totalPages: number;
  currentPage: number;
} {
  const totalRecords = rows.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);

  const startIdx = (safePage - 1) * pageSize;
  const endIdx = Math.min(startIdx + pageSize, totalRecords);
  const pageRows = rows.slice(startIdx, endIdx);

  const tableHtml = pageRows.map(row => buildWarningTableRows(row)).join('\n');

  return {
    tableHtml,
    paginationHtml: pagination(safePage, totalPages),
    totalPages,
    currentPage: safePage,
  };
}

/**
 * 获取预警详情弹窗 HTML
 * @param row 预警表格行数据
 * @returns 详情弹窗 HTML
 */
export function buildDetailModal(row: WarningTableRow): string {
  const sentimentLabel = row.sentimentResult.label === 'negative' ? '负向' :
                         row.sentimentResult.label === 'positive' ? '正向' : '中性';
  const sentimentClass = row.sentimentResult.label === 'negative' ? 'text-danger' :
                         row.sentimentResult.label === 'positive' ? 'text-success' : 'text-muted';

  return `
<div class="modal fade" id="modal-${escapeHtml(row.patientId)}" tabindex="-1">
  <div class="modal-dialog modal-lg">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title">患者 ${escapeHtml(row.patientId)} 预警详情</h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
      </div>
      <div class="modal-body">
        <div class="row">
          <div class="col-md-6">
            <h6>基本信息</h6>
            <table class="table table-sm">
              <tr><td>患者ID</td><td><strong>${escapeHtml(row.patientId)}</strong></td></tr>
              <tr><td>风险等级</td><td>${riskBadge(row.level)}</td></tr>
              <tr><td>综合评分</td><td><strong class="text-danger">${row.score.toFixed(2)}</strong> / 1.00</td></tr>
              <tr><td>呼叫角色</td><td>${escapeHtml(row.callerRole)}</td></tr>
            </table>
          </div>
          <div class="col-md-6">
            <h6>评分因子拆解</h6>
            <table class="table table-sm">
              <tr><td>情感因子</td><td>${row.factors.sentimentScore.toFixed(2)}</td></tr>
              <tr><td>症状严重度</td><td>${row.factors.symptomSeverity.toFixed(2)}</td></tr>
              <tr><td>症状数量</td><td>${row.factors.symptomCount}</td></tr>
              <tr><td>角色权重</td><td>${row.factors.callerRole.toFixed(2)}</td></tr>
            </table>
          </div>
        </div>
        <div class="row mt-3">
          <div class="col-md-6">
            <h6>情感分析</h6>
            <p class="${sentimentClass}">${sentimentLabel} (${row.sentimentResult.score.toFixed(2)})</p>
            ${row.sentimentResult.keywords.length > 0 ? `<p>关键词: ${row.sentimentResult.keywords.map(k => escapeHtml(k)).join(', ')}</p>` : ''}
          </div>
          <div class="col-md-6">
            <h6>症状标签</h6>
            <p>${symptomTagsCell(row.symptoms)}</p>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">关闭</button>
      </div>
    </div>
  </div>
</div>
  `.trim();
}

/**
 * 生成所有预警的详情弹窗 HTML
 */
export function buildAllDetailModals(rows: WarningTableRow[]): string {
  return rows.map(row => buildDetailModal(row)).join('\n');
}
