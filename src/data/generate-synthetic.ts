#!/usr/bin/env node

import { program } from 'commander';
import { generateSyntheticData, saveSyntheticData, FollowupRecord } from './synthetic-generator';
import * as path from 'path';

/**
 * 合成数据生成脚本 - 可独立运行的 CLI 工具
 * 支持自定义生成数量和输出路径
 */
program
  .name('generate-synthetic')
  .description('生成合成随访数据，用于测试和演示')
  .version('1.0.0');

program
  .option('-c, --count <number>', '生成记录总数', '100')
  .option('-o, --output <path>', '输出文件路径', './data/enhanced-followup.json')
  .option('--high <number>', '高风险记录数量', '20')
  .option('--moderate <number>', '中风险记录数量', '30')
  .option('--low <number>', '低风险记录数量', '50')
  .action((options) => {
    const total = parseInt(options.count, 10);
    const high = parseInt(options.high, 10);
    const moderate = parseInt(options.moderate, 10);
    const low = parseInt(options.low, 10);

    // 验证数量合理性
    if (high + moderate + low !== total) {
      console.warn(`警告: --high (${high}) + --moderate (${moderate}) + --low (${low}) = ${high + moderate + low}，不等于 --count (${total})`);
      console.warn('将使用 --count 作为总数，按比例分配');
    }

    console.log(`开始生成合成随访数据...`);
    console.log(`  高风险: ${high} 条`);
    console.log(`  中风险: ${moderate} 条`);
    console.log(`  低风险: ${low} 条`);
    console.log(`  总计: ${total} 条`);

    const records = generateSyntheticData(high, moderate, low);
    const outputPath = path.resolve(options.output);

    saveSyntheticData(records, outputPath);

    console.log(`\n成功生成 ${records.length} 条合成随访记录`);
    console.log(`输出路径: ${outputPath}`);

    // 输出统计信息
    const stats = {
      total: records.length,
      byRole: {
        patient: records.filter(r => r.callerRole === 'patient').length,
        family: records.filter(r => r.callerRole === 'family').length,
        nurse: records.filter(r => r.callerRole === 'nurse').length,
      },
      dateRange: {
        earliest: records.reduce((min, r) => r.recordDate < min ? r.recordDate : min, records[0].recordDate),
        latest: records.reduce((max, r) => r.recordDate > max ? r.recordDate : max, records[0].recordDate),
      }
    };

    console.log(`\n数据统计:`);
    console.log(`  患者本人呼叫: ${stats.byRole.patient}`);
    console.log(`  家属呼叫: ${stats.byRole.family}`);
    console.log(`  护士呼叫: ${stats.byRole.nurse}`);
    console.log(`  日期范围: ${stats.dateRange.earliest} ~ ${stats.dateRange.latest}`);
  });

program.parse(process.argv);