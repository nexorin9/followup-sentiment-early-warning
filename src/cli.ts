#!/usr/bin/env node
import { Command } from 'commander';
import { isAppError } from './utils/errors.js';

const program = new Command();

/**
 * 全局错误处理器
 */
function handleError(err: any, verbose: boolean): never {
  if (isAppError(err)) {
    console.error(`\n错误 [${err.code}]: ${err.message}`);
    if (verbose) {
      console.error('\n详细堆栈:');
      console.error(err.stack);
    }
  } else if (err instanceof Error) {
    console.error(`\n错误: ${err.message}`);
    if (verbose) {
      console.error('\n详细堆栈:');
      console.error(err.stack);
    }
  } else {
    console.error(`\n未知错误: ${String(err)}`);
    if (verbose && err?.stack) {
      console.error('\n详细堆栈:');
      console.error(err.stack);
    }
  }
  process.exit(1);
}

program
  .name('followup-warning')
  .description('出院随访早衰预警系统 - 对出院随访电话文本进行情感分析和症状关键词提取，识别潜在风险信号')
  .version('1.0.0')
  .requiredOption('-i, --input <path>', '输入文件路径（支持 CSV/JSON/Excel/TXT）')
  .option('-o, --output <dir>', '输出目录路径', './output')
  .option('-t, --threshold <number>', '风险评分阈值（0-1）', '0.6')
  .option('-v, --verbose', '显示详细日志和堆栈', false)
  .option('--use-llm', '使用 LLM 增强版情感分类器（需配置 ANTHROPIC_API_KEY）', false)
  .option('-I, --interactive', '启用交互式筛选模式', false);

program
  .command('analyze')
  .description('分析随访数据，输出预警列表到控制台')
  .addHelpText('after', `
示例:
  $ followup-warning --input data/followup.json analyze
  $ followup-warning --input data/followup.json --threshold 0.5 analyze
  $ followup-warning --input data/followup.json --verbose analyze --use-llm

说明:
  analyze 命令会加载随访数据，执行情感分析和风险评分，
  然后在控制台输出高/中/低风险预警列表。
  高风险（红色）表示需要重点关注，中风险（黄色）需要观察，
  低风险（绿色）为正常随访记录。`)
  .action(async function(_opts, cmd) {
    try {
      const parentOpts = cmd.parent.opts();
      const { analyze } = await import('./commands/analyze.js');
      await analyze({
        inputPath: parentOpts.input,
        outputDir: parentOpts.output,
        threshold: parseFloat(parentOpts.threshold),
        verbose: parentOpts.verbose,
        useLlm: parentOpts.useLlm,
        interactive: parentOpts.interactive,
      });
    } catch (err) {
      handleError(err, cmd.parent?.opts()?.verbose ?? false);
    }
  });

program
  .command('report')
  .description('生成 HTML 可视化仪表盘报告')
  .addHelpText('after', `
示例:
  $ followup-warning --input data/followup.json report
  $ followup-warning --input data/followup.json --output ./my-report report

说明:
  report 命令生成包含以下内容的 HTML 仪表盘:
  - 风险分布饼图（高/中/低风险占比）
  - 预警时间线（每日高风险预警数量趋势）
  - 预警详情表格（可点击查看完整信息）
  - 统计摘要卡片（总记录数、平均风险评分等）

输出文件:
  <output>/report.html （默认: ./output/report.html）`)
  .action(async function(_opts, cmd) {
    try {
      const parentOpts = cmd.parent.opts();
      const { report } = await import('./commands/report.js');
      await report({
        inputPath: parentOpts.input,
        outputDir: parentOpts.output,
        threshold: parseFloat(parentOpts.threshold),
        verbose: parentOpts.verbose,
      });
    } catch (err) {
      handleError(err, cmd.parent?.opts()?.verbose ?? false);
    }
  });

program
  .command('export')
  .description('导出预警结果为 CSV 和 JSON 格式')
  .addHelpText('after', `
示例:
  $ followup-warning --input data/followup.json export
  $ followup-warning --input data/followup.json --output ./exports export

说明:
  export 命令将预警结果导出为两种格式:
  - warnings.csv: 逗号分隔值，可用 Excel 打开
  - warnings.json: JSON 数组，包含完整预警详情

输出文件:
  <output>/warnings.csv
  <output>/warnings.json （默认: ./output/）`)
  .action(async function(_opts, cmd) {
    try {
      const parentOpts = cmd.parent.opts();
      const { exportData } = await import('./commands/export.js');
      await exportData({
        inputPath: parentOpts.input,
        outputDir: parentOpts.output,
        threshold: parseFloat(parentOpts.threshold),
        verbose: parentOpts.verbose,
      });
    } catch (err) {
      handleError(err, cmd.parent?.opts()?.verbose ?? false);
    }
  });

program
  .command('history')
  .description('查看指定患者的随访历史和风险趋势')
  .addHelpText('after', `
示例:
  $ followup-warning --input data/followup.json history --patient-id HR0001
  $ followup-warning --input data/followup.json --patient-id HR0002 --output ./reports history

说明:
  history 命令查询单个患者的所有随访记录，展示:
  - 每次随访的风险评分、症状、情感分析
  - 风险评分随时间的变化趋势（改善/稳定/恶化）
  - 自动生成 HTML 历史报告

必需参数:
  --patient-id <id>  患者ID（支持大小写不敏感）

输出文件:
  <output>/history-<patientId>.html （默认: ./output/history-<patientId>.html）`)
  .option('-p, --patient-id <id>', '患者ID（必需）')
  .action(async function(_opts, cmd) {
    try {
      const parentOpts = cmd.parent.opts();
      const { history } = await import('./commands/history.js');
      await history({
        inputPath: parentOpts.input,
        patientId: _opts.patientId,
        outputDir: parentOpts.output,
        verbose: cmd.parent?.opts()?.verbose ?? false,
      });
    } catch (err) {
      handleError(err, cmd.parent?.opts()?.verbose ?? false);
    }
  });

program.parse(process.argv);
