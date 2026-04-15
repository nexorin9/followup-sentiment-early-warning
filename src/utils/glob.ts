import * as fs from 'fs';
import * as path from 'path';
import { minimatch } from 'minimatch';

/**
 * 根据通配符模式获取匹配的文件列表
 * @param pattern 通配符模式，如 data/*.json
 * @param baseDir 基础目录，默认为当前工作目录
 * @returns 匹配的文件路径数组
 */
export function globMatch(pattern: string, baseDir?: string): string[] {
  const cwd = baseDir || process.cwd();
  const resolvedPattern = path.isAbsolute(pattern) ? pattern : path.join(cwd, pattern);

  // 提取目录和文件模式
  const lastSlash = resolvedPattern.lastIndexOf('/');
  const lastBackslash = resolvedPattern.lastIndexOf('\\');
  const separatorIndex = Math.max(lastSlash, lastBackslash);

  let dir: string;
  let filePattern: string;

  if (separatorIndex === -1) {
    dir = cwd;
    filePattern = resolvedPattern;
  } else {
    dir = resolvedPattern.substring(0, separatorIndex + 1);
    filePattern = resolvedPattern.substring(separatorIndex + 1);
  }

  // 如果目录不存在，返回空数组
  if (!fs.existsSync(dir)) {
    return [];
  }

  // 读取目录下所有文件
  const files = fs.readdirSync(dir);
  const matched: string[] = [];

  for (const file of files) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);

    // 只匹配文件，不匹配目录
    if (!stat.isFile()) continue;

    // 使用 minimatch 检查是否匹配
    if (minimatch(file, filePattern, { dot: true })) {
      matched.push(fullPath);
    }
  }

  return matched.sort();
}

/**
 * 检查路径是否是通配符模式
 */
export function isGlobPattern(input: string): boolean {
  return input.includes('*');
}
