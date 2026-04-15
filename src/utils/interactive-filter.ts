/**
 * 交互式筛选过滤模块
 * 支持按风险等级、症状类型、日期范围筛选预警结果
 */

import inquirer, { QuestionCollection } from 'inquirer';
import chalk from 'chalk';
import { RiskResult, RiskLevel } from '../analysis/risk-scorer';
import { SymptomTag } from '../analysis/symptom-extractor';

/**
 * 风险等级选项
 */
export const RISK_LEVEL_OPTIONS: { name: string; value: RiskLevel | 'all' }[] = [
  { name: '全部', value: 'all' },
  { name: '高风险', value: 'high' },
  { name: '中风险', value: 'moderate' },
  { name: '低风险', value: 'low' },
];

/**
 * 按风险等级筛选
 */
export function filterByLevel(results: RiskResult[], level: RiskLevel | 'all'): RiskResult[] {
  if (level === 'all') return results;
  return results.filter((r) => r.level === level);
}

/**
 * 按症状类型筛选
 */
export function filterBySymptom(results: RiskResult[], symptomWord: string): RiskResult[] {
  if (!symptomWord || symptomWord.trim() === '') return results;
  const keyword = symptomWord.trim().toLowerCase();
  return results.filter((r) =>
    r.symptoms.some((s) => s.word.toLowerCase().includes(keyword))
  );
}

/**
 * 按日期范围筛选
 */
export function filterByDateRange(
  results: RiskResult[],
  startDate?: string,
  endDate?: string
): RiskResult[] {
  return results.filter((r) => {
    if (!r.sentimentResult) return true;
    const recordDate = r.recordDate;
    if (!recordDate) return true;

    if (startDate && recordDate < startDate) return false;
    if (endDate && recordDate > endDate) return false;
    return true;
  });
}

/**
 * 按患者ID筛选
 */
export function filterByPatientId(results: RiskResult[], patientId: string): RiskResult[] {
  if (!patientId || patientId.trim() === '') return results;
  const keyword = patientId.trim().toLowerCase();
  return results.filter((r) => r.patientId.toLowerCase().includes(keyword));
}

/**
 * 获取所有症状类型列表
 */
export function getAllSymptomTypes(results: RiskResult[]): string[] {
  const symptomSet = new Set<string>();
  for (const r of results) {
    for (const s of r.symptoms) {
      symptomSet.add(s.word);
    }
  }
  return Array.from(symptomSet).sort();
}

/**
 * 获取所有症状类别列表
 */
export function getAllSymptomCategories(results: RiskResult[]): string[] {
  const categorySet = new Set<string>();
  for (const r of results) {
    for (const s of r.symptoms) {
      categorySet.add(s.category);
    }
  }
  return Array.from(categorySet).sort();
}

/**
 * 交互式风险等级筛选
 */
export async function interactiveLevelFilter(
  results: RiskResult[]
): Promise<{ level: RiskLevel | 'all'; filtered: RiskResult[] }> {
  const choices = RISK_LEVEL_OPTIONS.map((opt) => ({
    ...opt,
    name: `${opt.name} (${countByLevel(results, opt.value)}条)`,
  }));

  const { selectedLevel } = await inquirer.prompt([
    {
      type: 'list',
      name: 'selectedLevel',
      message: '请选择风险等级筛选:',
      choices,
      default: 0,
    },
  ]);

  return {
    level: selectedLevel,
    filtered: filterByLevel(results, selectedLevel),
  };
}

/**
 * 交互式症状类型筛选
 */
export async function interactiveSymptomFilter(
  results: RiskResult[]
): Promise<{ symptom: string; filtered: RiskResult[] }> {
  const symptomTypes = getAllSymptomTypes(results);

  const choices = [
    { name: '不限症状', value: '' },
    ...symptomTypes.map((s) => ({ name: s, value: s })),
  ];

  const { selectedSymptom } = await inquirer.prompt([
    {
      type: 'list',
      name: 'selectedSymptom',
      message: '请选择症状类型筛选:',
      choices,
      default: 0,
    },
  ]);

  return {
    symptom: selectedSymptom,
    filtered: filterBySymptom(results, selectedSymptom),
  };
}

/**
 * 交互式日期范围筛选
 */
export async function interactiveDateRangeFilter(
  results: RiskResult[]
): Promise<{ startDate: string; endDate: string; filtered: RiskResult[] }> {
  const { startDate, endDate } = await inquirer.prompt([
    {
      type: 'input',
      name: 'startDate',
      message: '输入开始日期 (YYYY-MM-DD，留空不限):',
      default: '',
      validate: (input: string) => {
        if (input === '') return true;
        const regex = /^\d{4}-\d{2}-\d{2}$/;
        if (!regex.test(input)) {
          return '日期格式应为 YYYY-MM-DD';
        }
        return true;
      },
    },
    {
      type: 'input',
      name: 'endDate',
      message: '输入结束日期 (YYYY-MM-DD，留空不限):',
      default: '',
      validate: (input: string) => {
        if (input === '') return true;
        const regex = /^\d{4}-\d{2}-\d{2}$/;
        if (!regex.test(input)) {
          return '日期格式应为 YYYY-MM-DD';
        }
        return true;
      },
    },
  ]);

  return {
    startDate,
    endDate,
    filtered: filterByDateRange(results, startDate || undefined, endDate || undefined),
  };
}

/**
 * 交互式患者ID筛选
 */
export async function interactivePatientIdFilter(
  results: RiskResult[]
): Promise<{ patientId: string; filtered: RiskResult[] }> {
  const { patientId } = await inquirer.prompt([
    {
      type: 'input',
      name: 'patientId',
      message: '输入患者ID关键词 (留空不限):',
      default: '',
    },
  ]);

  return {
    patientId,
    filtered: filterByPatientId(results, patientId),
  };
}

/**
 * 计算各风险等级数量
 */
function countByLevel(results: RiskResult[], level: RiskLevel | 'all'): number {
  if (level === 'all') return results.length;
  return results.filter((r) => r.level === level).length;
}

/**
 * 交互式筛选主函数
 */
export async function interactiveFilter(
  results: RiskResult[]
): Promise<RiskResult[]> {
  let filtered = [...results];
  let continueFiltering = true;

  console.log(chalk.bold('\n═══════ 交互式筛选 ═══════\n'));
  console.log(chalk.gray(`当前筛选结果: ${filtered.length} 条记录`));
  console.log(chalk.gray('(按 Ctrl+C 或选择"完成筛选"退出)\n'));

  while (continueFiltering) {
    const choices = [
      { name: '按风险等级筛选', value: 'level' },
      { name: '按症状类型筛选', value: 'symptom' },
      { name: '按日期范围筛选', value: 'date' },
      { name: '按患者ID筛选', value: 'patient' },
      { name: '重置筛选条件', value: 'reset' },
      { name: '完成筛选', value: 'done' },
    ];

    const { action } = await inquirer.prompt([
      {
        type: 'list',
        name: 'action',
        message: `当前 ${chalk.cyan(filtered.length.toString())} 条记录，请选择操作:`,
        choices,
        default: 5,
      },
    ]);

    switch (action) {
      case 'level': {
        const result = await interactiveLevelFilter(filtered);
        filtered = result.filtered;
        console.log(chalk.green(`已按风险等级 [${result.level === 'all' ? '全部' : result.level}] 筛选，剩余 ${filtered.length} 条\n`));
        break;
      }
      case 'symptom': {
        const result = await interactiveSymptomFilter(filtered);
        filtered = result.filtered;
        console.log(chalk.green(`已按症状 [${result.symptom || '不限'}] 筛选，剩余 ${filtered.length} 条\n`));
        break;
      }
      case 'date': {
        const result = await interactiveDateRangeFilter(filtered);
        filtered = result.filtered;
        console.log(chalk.green(`已按日期范围 [${result.startDate || '不限'} ~ ${result.endDate || '不限'}] 筛选，剩余 ${filtered.length} 条\n`));
        break;
      }
      case 'patient': {
        const result = await interactivePatientIdFilter(filtered);
        filtered = result.filtered;
        console.log(chalk.green(`已按患者ID [${result.patientId || '不限'}] 筛选，剩余 ${filtered.length} 条\n`));
        break;
      }
      case 'reset': {
        filtered = [...results];
        console.log(chalk.yellow('已重置筛选条件\n'));
        break;
      }
      case 'done': {
        continueFiltering = false;
        break;
      }
    }
  }

  console.log(chalk.bold('\n═══════ 筛选完成 ═══════\n'));
  return filtered;
}
