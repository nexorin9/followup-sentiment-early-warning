import fs from 'fs';
import path from 'path';

type LogLevel = 'info' | 'warn' | 'error';

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  details?: any;
}

class Logger {
  private logDir: string;
  private logFile: string;
  private stream: fs.WriteStream | null = null;

  constructor() {
    // Log directory is at project root/logs
    this.logDir = path.resolve(process.cwd(), 'logs');
    this.ensureLogDir();
    this.logFile = path.join(this.logDir, `app-${this.getDateString()}.log`);
    this.stream = fs.createWriteStream(this.logFile, { flags: 'a' });
  }

  private ensureLogDir(): void {
    if (!fs.existsSync(this.logDir)) {
      fs.mkdirSync(this.logDir, { recursive: true });
    }
  }

  private getDateString(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  private formatTimestamp(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
  }

  private formatMessage(level: LogLevel, message: string, details?: any): string {
    const entry: LogEntry = {
      timestamp: this.formatTimestamp(),
      level,
      message,
    };
    if (details !== undefined) {
      entry.details = details;
    }
    return JSON.stringify(entry);
  }

  private write(level: LogLevel, message: string, details?: any): void {
    const formatted = this.formatMessage(level, message, details);
    if (this.stream) {
      this.stream.write(formatted + '\n');
    }
  }

  info(message: string, details?: any): void {
    this.write('info', message, details);
  }

  warn(message: string, details?: any): void {
    this.write('warn', message, details);
  }

  error(message: string, details?: any): void {
    this.write('error', message, details);
  }

  close(): void {
    if (this.stream) {
      this.stream.end();
      this.stream = null;
    }
  }
}

// Singleton instance
let loggerInstance: Logger | null = null;

export function getLogger(): Logger {
  if (!loggerInstance) {
    loggerInstance = new Logger();
  }
  return loggerInstance;
}

export function info(message: string, details?: any): void {
  getLogger().info(message, details);
}

export function warn(message: string, details?: any): void {
  getLogger().warn(message, details);
}

export function error(message: string, details?: any): void {
  getLogger().error(message, details);
}

export function closeLogger(): void {
  if (loggerInstance) {
    loggerInstance.close();
    loggerInstance = null;
  }
}

export { Logger };
