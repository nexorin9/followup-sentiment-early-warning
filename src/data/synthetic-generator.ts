import * as fs from 'fs';
import * as path from 'path';
import chalk from 'chalk';

export type RiskLevel = 'high' | 'moderate' | 'low';

export interface FollowupRecord {
  patientId: string;
  recordDate: string;
  callContent: string;
  callerRole: 'patient' | 'family' | 'nurse';
  duration?: number;
}

/**
 * 呼叫角色生成器
 */
function generateCallerRole(): 'patient' | 'family' | 'nurse' {
  const rand = Math.random();
  if (rand < 0.6) return 'patient';
  if (rand < 0.9) return 'family';
  return 'nurse';
}

/**
 * 随机日期生成（近30天内）
 */
function randomDate(): string {
  const now = new Date();
  const daysAgo = Math.floor(Math.random() * 30);
  const d = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
  return d.toISOString().split('T')[0];
}

/**
 * 高风险记录生成器（并发症暗示语句）
 */
function generateHighRiskRecords(count: number): FollowupRecord[] {
  const templates = [
    '患者诉腹部疼痛加剧，比出院时更严重，伴有恶心呕吐',
    '伤口出现红肿热痛，怀疑感染，已自行服用抗生素',
    '术后持续发热，体温38.5度以上，已持续3天',
    '胸闷气短症状明显加重，轻微活动就喘不上气',
    '切口裂开，有液体渗出，颜色发黄',
    '头痛剧烈，服用止痛药无法缓解，还伴有呕吐',
    '下肢水肿明显加重，伴有皮肤发紫',
    '咳嗽加重，咳出黄脓痰，体温升高',
    '患者意识模糊，家属反映比出院时反应迟钝',
    '腹部胀痛明显，不能排气排便，怀疑肠梗阻',
    '血糖控制差，血糖仪测出来HI值，伴有口干多饮',
    '血压波动大，最高到180/110，伴有头晕',
    '术后切口剧烈疼痛，布洛芬无法控制',
    '患者呼吸困难加重，需要端坐呼吸',
    '引流管液体变浑浊，有异味',
    '皮肤出现大面积皮疹，伴有瘙痒',
    '排尿困难，伴有尿痛尿急',
    '四肢乏力加重，不能独自行走',
    '伤口部位麻木感消失，改为刺痛',
    '体温持续在39度以上，退烧药效果差',
  ];

  const records: FollowupRecord[] = [];
  for (let i = 0; i < count; i++) {
    const template = templates[i % templates.length];
    records.push({
      patientId: `HR${String(i + 1).padStart(4, '0')}`,
      recordDate: randomDate(),
      callContent: template,
      callerRole: generateCallerRole(),
      duration: Math.floor(Math.random() * 300) + 60,
    });
  }
  return records;
}

/**
 * 中等风险记录生成器（轻微不适但尚可观望）
 */
function generateModerateRiskRecords(count: number): FollowupRecord[] {
  const templates = [
    '患者诉偶有轻微咳嗽，无明显咳痰，休息后可缓解',
    '切口周围有些发痒，未见明显红肿',
    '轻微腹胀，食欲一般，大小便正常',
    '活动后略感气促，休息能缓解',
    '伤口略有牵扯感，动作大时有不适',
    '偶有头痛，程度轻，不影响日常活动',
    '轻微恶心，食欲稍差，未呕吐',
    '术后有些疲倦，睡眠一般',
    '下肢久站后有轻微水肿，抬高腿可消退',
    '体温偶尔37.3度，夜间为主',
    '轻微腹泻，2-3次/日，水样便',
    '排尿略有不畅，尿等待',
    '术后情绪有些焦虑，睡眠欠佳',
    '偶发心慌，持续时间短',
    '关节轻微酸痛，活动后明显',
    '轻微便秘，需要用力排便',
    '皮肤散在小红点，不痛不痒',
    '眼睑有些浮肿，下午为主',
    '轻微耳鸣，不影响听力',
    '牙龈出血，容易触发',
  ];

  const records: FollowupRecord[] = [];
  for (let i = 0; i < count; i++) {
    const template = templates[i % templates.length];
    records.push({
      patientId: `MR${String(i + 1).padStart(4, '0')}`,
      recordDate: randomDate(),
      callContent: template,
      callerRole: generateCallerRole(),
      duration: Math.floor(Math.random() * 240) + 45,
    });
  }
  return records;
}

/**
 * 低风险记录生成器（恢复良好，无异常主诉）
 */
function generateLowRiskRecords(count: number): FollowupRecord[] {
  const templates = [
    '患者恢复良好，伤口愈合正常，无不适主诉',
    '术后恢复顺利，已恢复正常饮食和活动',
    '患者精神状态好，大小便正常',
    '切口愈合良好，无红肿渗出',
    '患者已恢复正常工作生活，无明显不适',
    '无发热咳嗽，呼吸道症状消失',
    '胃肠道恢复良好，食欲正常',
    '疼痛控制良好，仅轻微不适',
    '活动耐力逐步恢复，无胸闷气短',
    '血压血糖控制平稳',
    '睡眠质量好，精神状态佳',
    '已停用止痛药，无疼痛主诉',
    '伤口缝线已拆除，愈合平整',
    '患者心情愉快，配合随访',
    '无恶心呕吐，消化功能正常',
    '四肢活动正常，无麻木无力',
    '皮肤无皮疹瘙痒等异常',
    '体重稳定，营养状况良好',
    '无尿频尿急，排尿正常',
    '复查各项指标正常',
  ];

  const records: FollowupRecord[] = [];
  for (let i = 0; i < count; i++) {
    const template = templates[i % templates.length];
    records.push({
      patientId: `LR${String(i + 1).padStart(4, '0')}`,
      recordDate: randomDate(),
      callContent: template,
      callerRole: generateCallerRole(),
      duration: Math.floor(Math.random() * 180) + 30,
    });
  }
  return records;
}

/**
 * 生成全部合成数据
 */
export function generateSyntheticData(
  highCount: number = 20,
  moderateCount: number = 20,
  lowCount: number = 20
): FollowupRecord[] {
  const highRecords = generateHighRiskRecords(highCount);
  const moderateRecords = generateModerateRiskRecords(moderateCount);
  const lowRecords = generateLowRiskRecords(lowCount);

  return [...highRecords, ...moderateRecords, ...lowRecords];
}

/**
 * 保存合成数据到JSON文件
 */
export function saveSyntheticData(records: FollowupRecord[], outputPath: string): void {
  const dir = path.dirname(outputPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(outputPath, JSON.stringify(records, null, 2), 'utf8');
}

// CLI 入口
if (require.main === module) {
  const outputPath = process.argv[2] || path.join(__dirname, '../../data/synthetic-followup.json');
  const records = generateSyntheticData(20, 20, 20);
  saveSyntheticData(records, outputPath);
  console.log(chalk.green(`生成 ${records.length} 条合成随访记录: ${outputPath}`));
}
