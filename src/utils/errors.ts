/**
 * 自定义错误类定义
 */

/**
 * 文件不存在错误
 */
export class FileNotFoundError extends Error {
  public readonly code = 'FILE_NOT_FOUND';
  public readonly filePath: string;

  constructor(filePath: string, message?: string) {
    super(message || `文件不存在: ${filePath}`);
    this.name = 'FileNotFoundError';
    this.filePath = filePath;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * 数据格式错误
 */
export class DataFormatError extends Error {
  public readonly code = 'DATA_FORMAT_ERROR';
  public readonly filePath: string;
  public readonly details?: any;

  constructor(filePath: string, message: string, details?: any) {
    super(message);
    this.name = 'DataFormatError';
    this.filePath = filePath;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * 字段缺失错误
 */
export class MissingFieldError extends Error {
  public readonly code = 'MISSING_FIELD';
  public readonly fieldName: string;
  public readonly recordId?: string;

  constructor(fieldName: string, recordId?: string, message?: string) {
    super(message || `缺少必需字段: ${fieldName}${recordId ? ` (记录: ${recordId})` : ''}`);
    this.name = 'MissingFieldError';
    this.fieldName = fieldName;
    this.recordId = recordId;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * 解析错误
 */
export class ParseError extends Error {
  public readonly code = 'PARSE_ERROR';
  public readonly filePath: string;
  public readonly line?: number;

  constructor(filePath: string, message: string, line?: number) {
    super(message);
    this.name = 'ParseError';
    this.filePath = filePath;
    this.line = line;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * 未知错误
 */
export class UnknownError extends Error {
  public readonly code = 'UNKNOWN_ERROR';
  public readonly originalError?: Error;

  constructor(message: string, originalError?: Error) {
    super(message);
    this.name = 'UnknownError';
    this.originalError = originalError;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * 错误类型联合类型
 */
export type AppError = FileNotFoundError | DataFormatError | MissingFieldError | ParseError | UnknownError;

/**
 * 判断是否为 AppError
 */
export function isAppError(err: any): err is AppError {
  return err && typeof err.code === 'string';
}

/**
 * 友好错误信息格式化
 */
export function formatErrorMessage(err: any, verbose: boolean = false): string {
  if (isAppError(err)) {
    let msg = `[${err.code}] ${err.message}`;
    if (verbose && err.stack) {
      msg += '\n' + err.stack;
    }
    return msg;
  }

  // 非 AppError 的错误
  if (err instanceof Error) {
    let msg = `[${err.name}] ${err.message}`;
    if (verbose && err.stack) {
      msg += '\n' + err.stack;
    }
    return msg;
  }

  return String(err);
}

/**
 * CLI 友好错误输出
 */
export function printError(err: any, verbose: boolean = false): void {
  const message = formatErrorMessage(err, verbose);
  console.error(message);
}
