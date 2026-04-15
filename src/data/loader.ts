import * as fs from 'fs';
import * as path from 'path';
import Papa from 'papaparse';
import * as xlsx from 'xlsx';
import { FileNotFoundError, DataFormatError, MissingFieldError, ParseError } from '../utils/errors.js';

export interface FollowupRecord {
  patientId: string;
  recordDate: string;
  callContent: string;
  callerRole: 'patient' | 'family' | 'nurse';
  duration?: number; // seconds
}

export interface ParseResult {
  records: FollowupRecord[];
  errors: string[];
}

/**
 * 自动检测文件格式
 */
export function detectFormat(filePath: string): 'csv' | 'json' | 'excel' | 'txt' | 'unknown' {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.csv':
      return 'csv';
    case '.json':
      return 'json';
    case '.xlsx':
    case '.xls':
      return 'excel';
    case '.txt':
      return 'txt';
    default:
      // 尝试读取文件头判断
      try {
        const fd = fs.openSync(filePath, 'r');
        const buffer = Buffer.alloc(10);
        fs.readSync(fd, buffer, 0, 10, 0);
        fs.closeSync(fd);
        const head = buffer.toString('utf8').trim();
        if (head.startsWith('{') || head.startsWith('[')) return 'json';
        if (head.includes(',')) return 'csv';
        return 'txt';
      } catch {
        return 'unknown';
      }
  }
}

/**
 * 解析 CSV 文件
 */
export function parseCSV(filePath: string): FollowupRecord[] {
  const content = fs.readFileSync(filePath, 'utf8');
  const result = Papa.parse<Record<string, string>>(content, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });

  return result.data.map((row) => ({
    patientId: row.patientId || row.patient_id || row['患者ID'] || '',
    recordDate: row.recordDate || row.record_date || row['记录日期'] || row.date || '',
    callContent: row.callContent || row.call_content || row['通话内容'] || row.content || '',
    callerRole: normalizeCallerRole(row.callerRole || row.caller_role || row['呼叫角色'] || ''),
    duration: row.duration ? parseInt(row.duration, 10) : undefined,
  }));
}

/**
 * 解析 JSON 文件
 */
export function parseJSON(filePath: string): FollowupRecord[] {
  const content = fs.readFileSync(filePath, 'utf8');
  const data = JSON.parse(content);

  // 支持数组或 { records: [...] } 格式
  const arr: any[] = Array.isArray(data) ? data : (data.records || data.data || []);

  return arr.map((item) => ({
    patientId: item.patientId || item.patient_id || item['患者ID'] || '',
    recordDate: item.recordDate || item.record_date || item['记录日期'] || item.date || '',
    callContent: item.callContent || item.call_content || item['通话内容'] || item.content || item.text || '',
    callerRole: normalizeCallerRole(item.callerRole || item.caller_role || item['呼叫角色'] || ''),
    duration: item.duration ? parseInt(String(item.duration), 10) : undefined,
  }));
}

/**
 * 解析 Excel 文件
 */
export function parseExcel(filePath: string): FollowupRecord[] {
  const workbook = xlsx.readFile(filePath);
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const data = xlsx.utils.sheet_to_json<Record<string, any>>(sheet, { defval: '' });

  return data.map((row) => ({
    patientId: row.patientId || row.patient_id || row['患者ID'] || '',
    recordDate: row.recordDate || row.record_date || row['记录日期'] || row.date || '',
    callContent: row.callContent || row.call_content || row['通话内容'] || row.content || '',
    callerRole: normalizeCallerRole(row.callerRole || row.caller_role || row['呼叫角色'] || ''),
    duration: row.duration ? parseInt(String(row.duration), 10) : undefined,
  }));
}

/**
 * 解析 TXT 文件（按行读取，每行一条记录，用 | 或 tab 分隔）
 * 期望格式：patientId|recordDate|callContent|callerRole 或 CSV 格式
 */
export function parseTXT(filePath: string): FollowupRecord[] {
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split(/\r?\n/).filter((l) => l.trim());

  return lines.map((line, idx) => {
    // 尝试 tab 分隔
    if (line.includes('\t')) {
      const parts = line.split('\t');
      if (parts.length >= 4) {
        return {
          patientId: parts[0].trim(),
          recordDate: parts[1].trim(),
          callContent: parts[2].trim(),
          callerRole: normalizeCallerRole(parts[3].trim()),
          duration: parts[4] ? parseInt(parts[4].trim(), 10) : undefined,
        };
      }
    }
    // 尝试 | 分隔
    if (line.includes('|')) {
      const parts = line.split('|');
      if (parts.length >= 4) {
        return {
          patientId: parts[0].trim(),
          recordDate: parts[1].trim(),
          callContent: parts[2].trim(),
          callerRole: normalizeCallerRole(parts[3].trim()),
          duration: parts[4] ? parseInt(parts[4].trim(), 10) : undefined,
        };
      }
    }
    // 兜底：整行作为 callContent，生成 placeholder
    return {
      patientId: `TXT_${idx + 1}`,
      recordDate: new Date().toISOString().split('T')[0],
      callContent: line.trim(),
      callerRole: 'patient' as const,
      duration: undefined,
    };
  });
}

/**
 * 标准化呼叫角色
 */
function normalizeCallerRole(role: string): 'patient' | 'family' | 'nurse' {
  const r = role.toLowerCase();
  if (r.includes('家') || r.includes('属') || r.includes('family')) return 'family';
  if (r.includes('护') || r.includes('nurse')) return 'nurse';
  return 'patient';
}

/**
 * 统一数据加载入口
 */
export function loadFollowupData(filePath: string): ParseResult {
  const errors: string[] = [];

  if (!fs.existsSync(filePath)) {
    throw new FileNotFoundError(filePath);
  }

  const format = detectFormat(filePath);
  let records: FollowupRecord[] = [];

  try {
    switch (format) {
      case 'csv':
        records = parseCSV(filePath);
        break;
      case 'json':
        records = parseJSON(filePath);
        break;
      case 'excel':
        records = parseExcel(filePath);
        break;
      case 'txt':
        records = parseTXT(filePath);
        break;
      default:
        throw new DataFormatError(filePath, `不支持的文件格式: ${format}`);
    }
  } catch (e: any) {
    if (e instanceof FileNotFoundError || e instanceof DataFormatError || e instanceof MissingFieldError || e instanceof ParseError) {
      throw e;
    }
    throw new DataFormatError(filePath, `解析文件失败: ${e.message}`);
  }

  // 过滤无效记录
  const validRecords = records.filter((r) => {
    if (!r.patientId || !r.callContent) {
      errors.push(`跳过无效记录 (patientId: ${r.patientId || '缺失'})`);
      return false;
    }
    return true;
  });

  return { records: validRecords, errors };
}
