# Follow-up Sentiment Early Warning System

> Follow-up call sentiment analysis and risk early warning system for discharged patients.

## Project Overview

This system performs sentiment analysis on follow-up call transcriptions to identify potential complications or readmission risk signals before patients proactively complain. It outputs risk-scored HTML dashboards and CSV warning lists.

## Core Features

- **Multi-format Data Loading**: Supports CSV/JSON/Excel/TXT four formats of follow-up data files
- **Sentiment Classification**: Rule-based Chinese sentiment dictionary, no LLM API required
- **Symptom Keyword Extraction**: Using nodejieba for word segmentation, extracting symptoms by system category
- **Multi-factor Risk Scoring**: Comprehensive sentiment score, symptom severity, and caller role generate risk scores
- **HTML Visualization Dashboard**: ECharts charts display risk distribution and warning timeline
- **CLI Interactive Tools**: Three sub-commands: analyze, report, export

## Tech Stack

- Node.js / TypeScript
- commander (CLI framework)
- papaparse (CSV parsing)
- xlsx (Excel reading)
- nodejieba (Chinese word segmentation)
- chalk (terminal highlighting)
- ECharts (chart visualization)
- Bootstrap 5 (frontend framework)

## Installation

```bash
# After cloning the project, enter the directory
cd followup-sentiment-early-warning/

# Install dependencies
npm install

# Compile TypeScript
npm run build
```

## Quick Start

### Complete Command Sequence Example

```bash
# 1. First-time use: Generate synthetic test data (optional)
npm run generate-data -- --count 100 --output data/enhanced-followup.json

# 2. Analyze follow-up data and view warning list in terminal
npm run analyze -- --input data/synthetic-followup.json --threshold 0.6

# 3. Generate HTML visualization dashboard
npm run report -- --input data/synthetic-followup.json --output ./output

# 4. Export warning data (CSV + JSON)
npm run export -- --input data/synthetic-followup.json --output ./output

# 5. View help information
node dist/cli.js --help
```

## CLI Commands

### analyze — Analyze Follow-up Data

```bash
# Basic usage
npm run analyze -- --input <file> [--threshold <0-1>]

# Example: Analyze JSON file with threshold 0.5
npm run analyze -- --input data/synthetic-followup.json --threshold 0.5

# Example: Analyze CSV file
npm run analyze -- --input data/followup.csv --threshold 0.6

# Example: Analyze Excel file
npm run analyze -- --input data/followup.xlsx --threshold 0.6

# Example: Enable LLM-enhanced classification (requires ANTHROPIC_API_KEY in .env)
npm run analyze -- --input data/synthetic-followup.json --use-llm

# Example: Verbose output mode
npm run analyze -- --input data/synthetic-followup.json --verbose
```

Output example:
```
🚨 High Risk Warning (8 patients)
   P001  Risk Score: 0.85  [Chest pain + Fever + Pain worsening]
   P015  Risk Score: 0.79  [Wound redness + Nausea]
   ...

⚠️ Medium Risk Warning (12 patients)
   P003  Risk Score: 0.62  [Mild cough + Diarrhea]
   ...

✅ Low Risk Warning (40 patients)
   P002  Risk Score: 0.21  [Recovering well, no discomfort]
   ...
```

### report — Generate HTML Report

```bash
# Basic usage
npm run report -- --input <file> --output <dir>

# Example: Generate report to output directory
npm run report -- --input data/synthetic-followup.json --output ./output

# Report includes:
#   - Risk distribution pie chart (high/medium/low risk proportion)
#   - Warning timeline (daily high-risk count trend)
#   - Warning details table (click to view complete information)
#   - Risk score statistical summary
```

### export — Export Warning Data

```bash
# Basic usage
npm run export -- --input <file> --output <dir>

# Example: Export to output directory
npm run export -- --input data/synthetic-followup.json --output ./output

# Output files:
#   output/warnings.csv  — Warning list (CSV format)
#   output/warnings.json — Warning list (JSON format, with complete scoring factors)
```

### history — View Patient Follow-up History

```bash
# View historical follow-up records for specified patient
node dist/cli.js history --patient-id P001

# Output shows all previous follow-ups and risk trend for that patient
```

### batch — Batch Analysis

```bash
# Support wildcard for batch analysis of multiple files
npm run analyze -- --input 'data/*.json'

# Generate aggregated report
npm run report -- --input 'data/*.json' --output ./batch-output
```

## Data Format

FollowupRecord field definition:

| Field | Type | Description |
|-------|------|-------------|
| patientId | string | Patient ID |
| recordDate | string | Record date (ISO format) |
| callContent | string | Follow-up call text content |
| callerRole | string | Caller role (patient/family/nurse) |
| duration | number | Call duration (seconds) |

## Sample Data

`data/synthetic-followup.json` contains 60 synthetic follow-up records (20 each of high/medium/low risk), ready for testing.

## Output Files

- `output/report.html` — HTML visualization dashboard
- `output/warnings.csv` — Warning list (CSV format)
- `output/warnings.json` — Warning list (JSON format)

## Configuration

Reference `.env.example` configuration file:

- `ANTHROPIC_API_KEY` — Optional, LLM-enhanced sentiment classification
- `DEFAULT_THRESHOLD` — Default risk score threshold
- `LOG_LEVEL` — Log level

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
