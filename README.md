# Follow-up Sentiment Early Warning System
# 出院随访早衰预警系统

> Follow-up call sentiment analysis and risk early warning system for discharged patients.

出院随访电话文本情感分析与风险预警系统。

## 项目简介 | Project Overview

对出院随访电话文本转录进行情感分析和症状关键词提取，在患者尚未主动投诉前识别潜在并发症/再入院风险信号，输出风险评分 HTML 仪表盘 + CSV 预警清单。

**English**: This system performs sentiment analysis on follow-up call transcriptions to identify potential complications or readmission risk signals before patients proactively complain. It outputs risk-scored HTML dashboards and CSV warning lists.

## 核心功能

- **多格式数据加载**：支持 CSV/JSON/Excel/TXT 四种格式的随访数据文件
- **情感分类**：基于规则的中文情感词典，无需 LLM API
- **症状关键词提取**：使用 nodejieba 分词，按系统分类提取症状
- **多因子风险评分**：综合情感得分、症状严重程度、呼叫角色生成风险评分
- **HTML 可视化仪表盘**：ECharts 图表展示风险分布、预警时间线
- **CLI 交互工具**：analyze、report、export 三个子命令

## 技术栈

- Node.js / TypeScript
- commander（CLI 框架）
- papaparse（CSV 解析）
- xlsx（Excel 读取）
- nodejieba（中文分词）
- chalk（终端高亮）
- ECharts（图表可视化）
- Bootstrap 5（前端框架）

## 安装 | Installation

```bash
# 克隆项目后进入目录
cd followup-sentiment-early-warning/

# 安装依赖
npm install

# 编译 TypeScript
npm run build
```

## 快速开始 | Quick Start

### 完整命令序列示例

```bash
# 1. 首次使用：生成合成测试数据（可选）
npm run generate-data -- --count 100 --output data/enhanced-followup.json

# 2. 分析随访数据并在终端查看预警列表
npm run analyze -- --input data/synthetic-followup.json --threshold 0.6

# 3. 生成 HTML 可视化仪表盘
npm run report -- --input data/synthetic-followup.json --output ./output

# 4. 导出预警数据（CSV + JSON）
npm run export -- --input data/synthetic-followup.json --output ./output

# 5. 查看帮助信息
node dist/cli.js --help
```

## CLI 命令详解 | CLI Commands

### analyze — 分析随访数据

```bash
# 基本用法
npm run analyze -- --input <file> [--threshold <0-1>]

# 示例：分析 JSON 文件，阈值 0.5
npm run analyze -- --input data/synthetic-followup.json --threshold 0.5

# 示例：分析 CSV 文件
npm run analyze -- --input data/followup.csv --threshold 0.6

# 示例：分析 Excel 文件
npm run analyze -- --input data/followup.xlsx --threshold 0.6

# 示例：启用 LLM 增强分类（需配置 .env 中的 ANTHROPIC_API_KEY）
npm run analyze -- --input data/synthetic-followup.json --use-llm

# 示例：详细输出模式
npm run analyze -- --input data/synthetic-followup.json --verbose
```

输出示例：
```
🚨 高风险预警 (8人)
   P001  风险评分: 0.85  [胸痛+发热+疼痛加剧]
   P015  风险评分: 0.79  [伤口红肿+恶心]
   ...

⚠️ 中风险预警 (12人)
   P003  风险评分: 0.62  [轻微咳嗽+腹泻]
   ...

✅ 低风险预警 (40人)
   P002  风险评分: 0.21  [恢复良好，无不适]
   ...
```

### report — 生成 HTML 报告

```bash
# 基本用法
npm run report -- --input <file> --output <dir>

# 示例：生成报告到 output 目录
npm run report -- --input data/synthetic-followup.json --output ./output

# 报告包含：
#   - 风险分布饼图（高/中/低风险占比）
#   - 预警时间线（每日高风险数量趋势）
#   - 预警详情表格（可点击查看完整信息）
#   - 风险评分统计摘要
```

### export — 导出预警数据

```bash
# 基本用法
npm run export -- --input <file> --output <dir>

# 示例：导出到 output 目录
npm run export -- --input data/synthetic-followup.json --output ./output

# 输出文件：
#   output/warnings.csv  — 预警列表（CSV格式）
#   output/warnings.json — 预警列表（JSON格式，含完整评分因子）
```

### history — 查看患者随访历史

```bash
# 查看指定患者的历史随访记录
node dist/cli.js history --patient-id P001

# 输出该患者历次随访及风险趋势
```

### batch — 批量分析

```bash
# 支持通配符批量分析多个文件
npm run analyze -- --input 'data/*.json'

# 生成聚合报告
npm run report -- --input 'data/*.json' --output ./batch-output
```

## 数据格式

FollowupRecord 字段定义：

| 字段 | 类型 | 说明 |
|------|------|------|
| patientId | string | 患者ID |
| recordDate | string | 记录日期（ISO格式） |
| callContent | string | 随访电话文本内容 |
| callerRole | string | 呼叫者角色（patient/family/nurse） |
| duration | number | 通话时长（秒） |

## 示例数据

`data/synthetic-followup.json` 包含 60 条合成随访记录（高/中/低风险各 20 条），可直接用于测试。

## 输出文件

- `output/report.html` — HTML 可视化仪表盘
- `output/warnings.csv` — 预警列表（CSV 格式）
- `output/warnings.json` — 预警列表（JSON 格式）

## 配置

参考 `.env.example` 配置文件：

- `ANTHROPIC_API_KEY` — 可选，LLM 增强版情感分类
- `DEFAULT_THRESHOLD` — 默认风险评分阈值
- `LOG_LEVEL` — 日志级别

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
