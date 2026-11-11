import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { spawn } from 'node:child_process';

import Database from 'better-sqlite3';
import { RecommendationStrength } from '@prisma/client';
import {
	Condition,
	ConditionGroup,
	WorkflowData,
	WorkflowEdge,
	WorkflowNode
} from '@repo/shared-types';
import { init } from 'z3-solver';

import { ExpandedGuideline } from '@/cig/guideline/entities/expanded-guideline.entity';
import { ContributionWithTransition } from '@/cig/contribution/contribution.interface';
import { RecommendationWithContributions } from '@/cig/recommendation/recommendation.interface';
import { InteractionResult } from '@/interaction/interaction-rule.interface';
import { InteractionService } from '@/interaction/interaction.service';
import { AlternativeInteractionRule } from '@/interaction/rules/alternative.rule';
import { ContributionContradictionInteractionRule } from '@/interaction/rules/contribution_contradiction.rule';
import { DivergentInteractionRule } from '@/interaction/rules/divergent.rule';
import { RecommendationContradictionInteractionRule } from '@/interaction/rules/recommendation_contradiction.rule';
import { RepairableInteractionRule } from '@/interaction/rules/repairable.rule';
import { RepetitionInteractionRule } from '@/interaction/rules/repetition.rule';
import { SideEffectInteractionRule } from '@/interaction/rules/side_effect.rule';
import { analyseWorkflows } from '@/interaction/workflow/analyser';
import {
	checkPathConditionsCompatible,
	collectPathConditions
} from '@/interaction/workflow/conditions';
import { buildWorkflowIndex } from '@/interaction/workflow/utils';
import { SNOMEDSubsumes } from '@/snomed/snomed.interface';

type SuiteName = 'all' | 'interaction' | 'workflow' | 'path';
type RunMode = 'default' | 'smoke';
type CompatibilityMode = 'compatible' | 'disjoint';
type PlanName = 'none' | 'auto' | 'auto-smoke';
type SnomedMode = 'equivalent' | 'sqlite-nocache' | 'sqlite-cache';
type InteractionWorkload = 'repetition' | 'subsumption';

interface CliOptions {
	suite: SuiteName;
	mode: RunMode;
	repeats: number;
	warmup: number;
	outDir: string;
	plan: PlanName;
	snomedMode: SnomedMode;
	tcDbPath: string;
	gcBetweenRuns: boolean;
	z3SingleThread: boolean;
	childMode: boolean;
	logFile: string | null;
	scenarioName: string | null;
	sampleMode: boolean;
	sampleOutputFile: string | null;
	sweepParam: string | null;
	sweepValues: string[];
	setValues: Record<string, string>;
}

interface BenchmarkScenario<TParams> {
	name: string;
	suite: Exclude<SuiteName, 'all'>;
	params: TParams;
}

interface BenchmarkSummary {
	avgMs: number;
	minMs: number;
	maxMs: number;
	p50Ms: number;
	p95Ms: number;
}

interface RunMetadata {
	runId: string;
	nodeVersion: string;
	startedAt: string;
	options: CliOptions;
	filePath: string;
}

interface InteractionScenarioParams {
	recommendationCount: number;
	targetInteractions: number;
	fillerNodesPerTransition: number;
	workload: InteractionWorkload;
}

interface WorkflowScenarioParams {
	workflowCount: number;
	decisionDepth: number;
	branchFactor: number;
	segmentLength: number;
	conditionsPerEdge: number;
	compatibilityMode: CompatibilityMode;
}

interface PathScenarioParams {
	pathLength: number;
	conditionsPerEdge: number;
	compatible: boolean;
}

interface CsvRow {
	runId: string;
	suite: string;
	scenario: string;
	sweepParam: string;
	sweepValue: string;
	paramsJson: string;
	avgMs: string;
	minMs: string;
	maxMs: string;
	p50Ms: string;
	p95Ms: string;
	metricsJson: string;
}

interface SweepPlanStep {
	name: string;
	suite: Exclude<SuiteName, 'all'>;
	sweepParam: string;
	values: string[];
	setValues: Record<string, string>;
	optionOverrides?: Partial<Pick<CliOptions, 'snomedMode' | 'tcDbPath'>>;
}

interface SnomedLookup {
	subsumes(codeA: string, codeB: string): Promise<SNOMEDSubsumes>;
	close?(): void;
}

class JsonlLogger {
	readonly filePath: string;
	readonly summaryCsvPath: string;

	constructor(private readonly metadata: RunMetadata) {
		this.filePath = metadata.filePath;
		this.summaryCsvPath = this.filePath.replace(/\.jsonl$/, '.summary.csv');
		fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
		if (!fs.existsSync(this.filePath) || fs.statSync(this.filePath).size === 0) {
			this.write({ event: 'run_start', ...metadata });
		}
		if (!fs.existsSync(this.summaryCsvPath)) {
			fs.writeFileSync(
				this.summaryCsvPath,
				'runId,suite,scenario,sweepParam,sweepValue,paramsJson,avgMs,minMs,maxMs,p50Ms,p95Ms,metricsJson\n',
				'utf8'
			);
		}
	}

	write(record: Record<string, unknown>): void {
		fs.appendFileSync(this.filePath, JSON.stringify(record) + '\n', 'utf8');
	}

	appendSummaryRow(row: CsvRow): void {
		const cells = [
			row.runId,
			row.suite,
			row.scenario,
			row.sweepParam,
			row.sweepValue,
			row.paramsJson,
			row.avgMs,
			row.minMs,
			row.maxMs,
			row.p50Ms,
			row.p95Ms,
			row.metricsJson
		].map(csvEscape);
		fs.appendFileSync(this.summaryCsvPath, cells.join(',') + '\n', 'utf8');
	}

	get runId(): string {
		return this.metadata.runId;
	}

	finish(): void {
		if (this.metadata.options.childMode) {
			return;
		}

		this.write({
			event: 'run_end',
			runId: this.metadata.runId,
			finishedAt: new Date().toISOString()
		});
	}
}

class BenchmarkSnomedService {
	async subsumes(codeA: string, codeB: string): Promise<SNOMEDSubsumes> {
		return codeA === codeB ? SNOMEDSubsumes.EQUIVALENT : SNOMEDSubsumes.NONE;
	}
}

class BenchmarkSqliteSnomedService implements SnomedLookup {
	private readonly db: Database.Database;
	private readonly lookupStatement: Database.Statement;
	private readonly cache = new Map<string, SNOMEDSubsumes>();

	constructor(
		dbPath: string,
		private readonly useCache: boolean
	) {
		this.db = new Database(dbPath, { readonly: true });
		this.lookupStatement = this.db.prepare(
			'SELECT 1 FROM transitive_closure WHERE child = ? AND ancestor = ? LIMIT 1'
		);
	}

	async subsumes(codeA: string, codeB: string): Promise<SNOMEDSubsumes> {
		if (codeA === codeB) return SNOMEDSubsumes.EQUIVALENT;

		const cacheKey = `${codeA}|${codeB}`;
		if (this.useCache) {
			const cached = this.cache.get(cacheKey);
			if (cached) {
				return cached;
			}
		}

		let value = SNOMEDSubsumes.NONE;
		const aSubsumesB = this.lookupStatement.get(codeB, codeA);
		if (aSubsumesB) {
			value = SNOMEDSubsumes.SUBSUMES;
		} else {
			const aSubsumedBy = this.lookupStatement.get(codeA, codeB);
			if (aSubsumedBy) {
				value = SNOMEDSubsumes.SUMSUMED_BY;
			}
		}

		if (this.useCache) {
			this.cache.set(cacheKey, value);
			this.cache.set(`${codeB}|${codeA}`, reverseSubsumption(value));
		}

		return value;
	}

	close(): void {
		this.db.close();
	}
}

class IdFactory {
	private nextGuidelineId = 1;
	private nextRecommendationId = 1;
	private nextContributionId = 1;
	private nextTransitionId = 1;

	guidelineId(): number {
		return this.nextGuidelineId++;
	}

	recommendationId(): number {
		return this.nextRecommendationId++;
	}

	contributionId(): number {
		return this.nextContributionId++;
	}

	transitionId(): number {
		return this.nextTransitionId++;
	}
}

function parseArgs(argv: string[]): CliOptions {
	const defaults: CliOptions = {
		suite: 'all',
		mode: 'default',
		repeats: 5,
		warmup: 1,
		outDir: 'benchmark-results',
		plan: 'none',
		snomedMode: 'equivalent',
		tcDbPath: '../../scripts/transitiveclosure/snomed.db',
		gcBetweenRuns: false,
		z3SingleThread: true,
		childMode: false,
		logFile: null,
		scenarioName: null,
		sampleMode: false,
		sampleOutputFile: null,
		sweepParam: null,
		sweepValues: [],
		setValues: {}
	};

	const options = { ...defaults };

	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		const next = argv[i + 1];

		switch (arg) {
			case '--suite':
				if (next && isSuiteName(next)) {
					options.suite = next;
					i++;
				}
				break;
			case '--mode':
				if (next === 'default' || next === 'smoke') {
					options.mode = next;
					i++;
				}
				break;
			case '--repeats':
				if (next) {
					options.repeats = Math.max(1, Number.parseInt(next, 10) || defaults.repeats);
					i++;
				}
				break;
			case '--warmup':
				if (next) {
					options.warmup = Math.max(0, Number.parseInt(next, 10) || defaults.warmup);
					i++;
				}
				break;
			case '--out-dir':
				if (next) {
					options.outDir = next;
					i++;
				}
				break;
			case '--plan':
				if (next === 'none' || next === 'auto' || next === 'auto-smoke') {
					options.plan = next;
					i++;
				}
				break;
			case '--snomed-mode':
				if (next === 'equivalent' || next === 'sqlite-nocache' || next === 'sqlite-cache') {
					options.snomedMode = next;
					i++;
				}
				break;
			case '--tc-db-path':
				if (next) {
					options.tcDbPath = next;
					i++;
				}
				break;
			case '--gc-between-runs':
				options.gcBetweenRuns = true;
				break;
			case '--z3-parallel':
				options.z3SingleThread = false;
				break;
			case '--child-mode':
				options.childMode = true;
				break;
			case '--log-file':
				if (next) {
					options.logFile = next;
					i++;
				}
				break;
			case '--scenario':
				if (next) {
					options.scenarioName = next;
					i++;
				}
				break;
			case '--sample-mode':
				options.sampleMode = true;
				break;
			case '--sample-output-file':
				if (next) {
					options.sampleOutputFile = next;
					i++;
				}
				break;
			case '--sweep':
				if (next) {
					options.sweepParam = next;
					i++;
				}
				break;
			case '--values':
				if (next) {
					options.sweepValues = next
						.split(',')
						.map((value) => value.trim())
						.filter(Boolean);
					i++;
				}
				break;
			case '--set':
				if (next) {
					const separatorIndex = next.indexOf('=');
					if (separatorIndex > 0) {
						const key = next.slice(0, separatorIndex).trim();
						const value = next.slice(separatorIndex + 1).trim();
						if (key) {
							options.setValues[key] = value;
						}
					}
					i++;
				}
				break;
			default:
				break;
		}
	}

	return options;
}

function isSuiteName(value: string): value is SuiteName {
	return value === 'all' || value === 'interaction' || value === 'workflow' || value === 'path';
}

function timestampId(): string {
	return new Date().toISOString().replace(/[:.]/g, '-');
}

function slugify(value: string): string {
	return value.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function choose2(n: number): number {
	return (n * (n - 1)) / 2;
}

function sumCounts(values: number[]): number {
	return values.reduce((total, value) => total + value, 0);
}

function average(values: number[]): number {
	return sumCounts(values) / values.length;
}

function percentile(sortedValues: number[], p: number): number {
	if (sortedValues.length === 0) return 0;
	const index = Math.min(sortedValues.length - 1, Math.ceil(sortedValues.length * p) - 1);
	return sortedValues[index] ?? sortedValues[sortedValues.length - 1]!;
}

function csvEscape(value: string): string {
	if (/[",\n]/.test(value)) {
		return `"${value.replace(/"/g, '""')}"`;
	}
	return value;
}

function formatMs(value: number): string {
	return value.toFixed(4);
}

function reverseSubsumption(value: SNOMEDSubsumes): SNOMEDSubsumes {
	switch (value) {
		case SNOMEDSubsumes.SUBSUMES:
			return SNOMEDSubsumes.SUMSUMED_BY;
		case SNOMEDSubsumes.SUMSUMED_BY:
			return SNOMEDSubsumes.SUBSUMES;
		default:
			return value;
	}
}

function resolveTcDbPath(tcDbPath: string): string {
	return path.isAbsolute(tcDbPath) ? tcDbPath : path.resolve(process.cwd(), tcDbPath);
}

function createSnomedLookup(options: CliOptions): SnomedLookup {
	switch (options.snomedMode) {
		case 'equivalent':
			return new BenchmarkSnomedService();
		case 'sqlite-cache':
			return new BenchmarkSqliteSnomedService(resolveTcDbPath(options.tcDbPath), true);
		case 'sqlite-nocache':
			return new BenchmarkSqliteSnomedService(resolveTcDbPath(options.tcDbPath), false);
		default:
			throw new Error(`Unsupported SNOMED mode: ${options.snomedMode}`);
	}
}

function configureZ3ForBenchmarks(
	z3Init: Awaited<ReturnType<typeof init>>,
	options: CliOptions
): void {
	z3Init.resetParams();

	if (options.z3SingleThread) {
		z3Init.setParam('parallel.enable', 'false');
		z3Init.setParam('smt.threads', '1');
		z3Init.setParam('sat.threads', '1');
	}
}

function summariseDurations(durations: number[]): BenchmarkSummary {
	const sorted = [...durations].sort((left, right) => left - right);
	return {
		avgMs: average(durations),
		minMs: sorted[0] ?? 0,
		maxMs: sorted[sorted.length - 1] ?? 0,
		p50Ms: percentile(sorted, 0.5),
		p95Ms: percentile(sorted, 0.95)
	};
}

function totalInteractions(result: InteractionResult): number {
	return Object.values(result).reduce((total, pairs) => total + pairs.length, 0);
}

function parseIntegerOption(name: string, rawValue: string): number {
	const parsed = Number.parseInt(rawValue, 10);
	if (!Number.isFinite(parsed)) {
		throw new Error(`Expected integer value for ${name}, got '${rawValue}'`);
	}
	return parsed;
}

function parseBooleanOption(name: string, rawValue: string): boolean {
	if (rawValue === 'true') return true;
	if (rawValue === 'false') return false;
	throw new Error(`Expected boolean value for ${name}, got '${rawValue}'`);
}

function parseCompatibilityMode(name: string, rawValue: string): CompatibilityMode {
	if (rawValue === 'compatible' || rawValue === 'disjoint') {
		return rawValue;
	}
	throw new Error(`Expected compatibility mode for ${name}, got '${rawValue}'`);
}

function requireSweepConfig(options: CliOptions): { sweepParam: string; sweepValues: string[] } {
	if (!options.sweepParam || options.sweepValues.length === 0) {
		throw new Error('Sweep mode requires both --sweep <param> and --values <v1,v2,...>');
	}

	return {
		sweepParam: options.sweepParam,
		sweepValues: options.sweepValues
	};
}

function createSweptScenarios<TParams>(
	suite: Exclude<SuiteName, 'all'>,
	base: TParams,
	options: CliOptions,
	applyValue: (params: TParams, key: string, rawValue: string) => TParams
): BenchmarkScenario<TParams>[] {
	const sweep = requireSweepConfig(options);

	const baseParams = Object.entries(options.setValues).reduce(
		(params, [key, value]) => applyValue(params, key, value),
		base
	);

	return sweep.sweepValues.map((rawValue) => {
		let params = applyValue(baseParams, sweep.sweepParam, rawValue);
		if (suite === 'interaction') {
			params = normaliseInteractionParams(
				params as InteractionScenarioParams,
				sweep.sweepParam,
				options.setValues
			) as TParams;
		}
		return {
			name: `${suite}-scale-${slugify(sweep.sweepParam)}-${slugify(rawValue)}`,
			suite,
			params
		};
	});
}

function normaliseInteractionParams(
	params: InteractionScenarioParams,
	sweepParam?: string | null,
	setValues: Record<string, string> = {}
): InteractionScenarioParams {
	const hasExplicitRecommendationCount =
		sweepParam === 'recommendationCount' || 'recommendationCount' in setValues;

	if (params.workload !== 'subsumption' && hasExplicitRecommendationCount) {
		return params;
	}

	return {
		...params,
		recommendationCount: params.targetInteractions + 1
	};
}

function applyInteractionParam(
	params: InteractionScenarioParams,
	key: string,
	rawValue: string
): InteractionScenarioParams {
	switch (key) {
		case 'recommendationCount':
			return { ...params, recommendationCount: parseIntegerOption(key, rawValue) };
		case 'targetInteractions':
			return { ...params, targetInteractions: parseIntegerOption(key, rawValue) };
		case 'fillerNodesPerTransition':
			return { ...params, fillerNodesPerTransition: parseIntegerOption(key, rawValue) };
		case 'workload':
			if (rawValue === 'repetition' || rawValue === 'subsumption') {
				return { ...params, workload: rawValue };
			}
			throw new Error(`Expected interaction workload for ${key}, got '${rawValue}'`);
		default:
			throw new Error(`Unknown interaction parameter '${key}'`);
	}
}

function applyWorkflowParam(
	params: WorkflowScenarioParams,
	key: string,
	rawValue: string
): WorkflowScenarioParams {
	switch (key) {
		case 'workflowCount':
			return { ...params, workflowCount: parseIntegerOption(key, rawValue) };
		case 'decisionDepth':
			return { ...params, decisionDepth: parseIntegerOption(key, rawValue) };
		case 'branchFactor':
			return { ...params, branchFactor: parseIntegerOption(key, rawValue) };
		case 'segmentLength':
			return { ...params, segmentLength: parseIntegerOption(key, rawValue) };
		case 'conditionsPerEdge':
			return { ...params, conditionsPerEdge: parseIntegerOption(key, rawValue) };
		case 'compatibilityMode':
			return { ...params, compatibilityMode: parseCompatibilityMode(key, rawValue) };
		default:
			throw new Error(`Unknown workflow parameter '${key}'`);
	}
}

function applyPathParam(
	params: PathScenarioParams,
	key: string,
	rawValue: string
): PathScenarioParams {
	switch (key) {
		case 'pathLength':
			return { ...params, pathLength: parseIntegerOption(key, rawValue) };
		case 'conditionsPerEdge':
			return { ...params, conditionsPerEdge: parseIntegerOption(key, rawValue) };
		case 'compatible':
			return { ...params, compatible: parseBooleanOption(key, rawValue) };
		default:
			throw new Error(`Unknown path parameter '${key}'`);
	}
}

function createLogger(options: CliOptions): JsonlLogger {
	const runId = timestampId();
	const filePath = options.logFile
		? path.resolve(process.cwd(), options.logFile)
		: path.resolve(process.cwd(), options.outDir, `benchmark-${runId}.jsonl`);
	return new JsonlLogger({
		runId,
		nodeVersion: process.version,
		startedAt: new Date().toISOString(),
		options,
		filePath
	});
}

function withOverrides(options: CliOptions, overrides: Partial<CliOptions>): CliOptions {
	return {
		...options,
		...overrides,
		setValues: overrides.setValues ? { ...overrides.setValues } : { ...options.setValues },
		sweepValues: overrides.sweepValues ? [...overrides.sweepValues] : [...options.sweepValues]
	};
}

function cliArgsForOptions(options: CliOptions): string[] {
	const args: string[] = [];
	args.push('--suite', options.suite);
	args.push('--mode', options.mode);
	args.push('--repeats', String(options.repeats));
	args.push('--warmup', String(options.warmup));
	args.push('--out-dir', options.outDir);
	args.push('--plan', options.plan);
	args.push('--snomed-mode', options.snomedMode);
	args.push('--tc-db-path', options.tcDbPath);
	if (options.gcBetweenRuns) args.push('--gc-between-runs');
	if (!options.z3SingleThread) args.push('--z3-parallel');
	if (options.childMode) args.push('--child-mode');
	if (options.logFile) args.push('--log-file', options.logFile);
	if (options.scenarioName) args.push('--scenario', options.scenarioName);
	if (options.sampleMode) args.push('--sample-mode');
	if (options.sampleOutputFile) args.push('--sample-output-file', options.sampleOutputFile);
	if (options.sweepParam) args.push('--sweep', options.sweepParam);
	if (options.sweepValues.length > 0) args.push('--values', options.sweepValues.join(','));
	for (const [key, value] of Object.entries(options.setValues)) {
		args.push('--set', `${key}=${value}`);
	}
	return args;
}

function spawnBenchmarkProcess(options: CliOptions): Promise<void> {
	const scriptPath = process.argv[1];
	if (!scriptPath) {
		throw new Error('Cannot determine benchmark script path for child process launch');
	}

	const args = [...process.execArgv, scriptPath, ...cliArgsForOptions(options)];

	return new Promise<void>((resolve, reject) => {
		const child = spawn(process.execPath, args, {
			cwd: process.cwd(),
			stdio: 'inherit',
			env: process.env
		});

		child.on('error', reject);
		child.on('exit', (code, signal) => {
			if (code === 0) {
				resolve();
				return;
			}

			reject(
				new Error(
					`Child benchmark process for suite '${options.suite}' failed with code ${code ?? 'null'} and signal ${signal ?? 'null'}`
				)
			);
		});
	});
}

function selectScenarios<TParams>(
	scenarios: BenchmarkScenario<TParams>[],
	options: CliOptions
): BenchmarkScenario<TParams>[] {
	if (!options.scenarioName) {
		return scenarios;
	}

	const scenario = scenarios.find((candidate) => candidate.name === options.scenarioName);
	if (!scenario) {
		throw new Error(`Scenario '${options.scenarioName}' not found for suite '${options.suite}'`);
	}

	return [scenario];
}

interface SampleRunResult<TMetrics extends Record<string, unknown>> {
	durationMs: number;
	metrics: TMetrics;
}

async function runMeasuredScenarioInChildProcess<TParams, TMetrics extends Record<string, unknown>>(
	logger: JsonlLogger,
	scenario: BenchmarkScenario<TParams>,
	options: CliOptions
): Promise<void> {
	for (let warmupIteration = 0; warmupIteration < options.warmup; warmupIteration++) {
		await runScenarioSampleInChildProcess<TMetrics>(scenario, options);
		if (options.gcBetweenRuns && typeof global.gc === 'function') {
			global.gc();
		}
	}

	const durations: number[] = [];
	let lastMetrics: TMetrics | null = null;

	for (let iteration = 1; iteration <= options.repeats; iteration++) {
		const startedAt = new Date().toISOString();
		const sample = await runScenarioSampleInChildProcess<TMetrics>(scenario, options);
		const heapUsedBytes = process.memoryUsage().heapUsed;

		durations.push(sample.durationMs);
		lastMetrics = sample.metrics;
		logger.write({
			event: 'sample',
			runId: logger.runId,
			suite: scenario.suite,
			scenario: scenario.name,
			params: scenario.params as unknown as Record<string, unknown>,
			iteration,
			startedAt,
			durationMs: sample.durationMs,
			heapUsedBytes,
			metrics: sample.metrics
		});

		console.log(
			`[${scenario.suite}] ${scenario.name} iteration ${iteration}/${options.repeats}: ${sample.durationMs.toFixed(2)} ms`
		);

		if (options.gcBetweenRuns && typeof global.gc === 'function') {
			global.gc();
		}
	}

	const summary = summariseDurations(durations);
	logger.write({
		event: 'summary',
		runId: logger.runId,
		suite: scenario.suite,
		scenario: scenario.name,
		params: scenario.params as unknown as Record<string, unknown>,
		summary,
		metrics: lastMetrics
	});

	const sweepParam = options.sweepParam ?? '';
	const paramsObject = scenario.params as Record<string, unknown>;
	const rawSweepValue = sweepParam ? paramsObject[sweepParam] : undefined;
	logger.appendSummaryRow({
		runId: logger.runId,
		suite: scenario.suite,
		scenario: scenario.name,
		sweepParam,
		sweepValue: rawSweepValue === undefined ? '' : String(rawSweepValue),
		paramsJson: JSON.stringify(paramsObject),
		avgMs: formatMs(summary.avgMs),
		minMs: formatMs(summary.minMs),
		maxMs: formatMs(summary.maxMs),
		p50Ms: formatMs(summary.p50Ms),
		p95Ms: formatMs(summary.p95Ms),
		metricsJson: JSON.stringify(lastMetrics ?? {})
	});
}

async function runScenarioSampleInChildProcess<TMetrics extends Record<string, unknown>>(
	scenario: BenchmarkScenario<unknown>,
	options: CliOptions
): Promise<SampleRunResult<TMetrics>> {
	const sampleOutputFile = path.resolve(
		process.cwd(),
		options.outDir,
		`benchmark-sample-${timestampId()}-${slugify(scenario.name)}.json`
	);
	fs.mkdirSync(path.dirname(sampleOutputFile), { recursive: true });

	await spawnBenchmarkProcess(
		withOverrides(options, {
			suite: scenario.suite,
			plan: 'none',
			childMode: true,
			scenarioName: scenario.name,
			sampleMode: true,
			sampleOutputFile,
			repeats: 1,
			warmup: 0
		})
	);

	const raw = fs.readFileSync(sampleOutputFile, 'utf8');
	fs.rmSync(sampleOutputFile, { force: true });
	return JSON.parse(raw) as SampleRunResult<TMetrics>;
}

async function writeSampleResult(options: CliOptions): Promise<void> {
	if (!options.sampleOutputFile) {
		throw new Error('Sample mode requires --sample-output-file');
	}

	const z3Init = await init();
	configureZ3ForBenchmarks(z3Init, options);

	try {
		let metrics: Record<string, unknown>;
		switch (options.suite) {
			case 'workflow': {
				const scenario = selectScenarios(workflowScenarios(options.mode, options), options)[0];
				metrics = await executeWorkflowScenario(scenario, z3Init);
				break;
			}
			case 'path': {
				const scenario = selectScenarios(pathScenarios(options.mode, options), options)[0];
				metrics = await executePathScenario(scenario, z3Init);
				break;
			}
			default:
				throw new Error(`Sample mode is unsupported for suite '${options.suite}'`);
		}

		fs.writeFileSync(options.sampleOutputFile, JSON.stringify({ durationMs: 0, metrics }), 'utf8');
	} finally {
		z3Init.em.PThread.terminateAllThreads();
	}
}

async function measureAndWriteSampleResult(options: CliOptions): Promise<void> {
	const beforeMs = performance.now();
	await writeSampleResult(options);
	if (!options.sampleOutputFile) {
		throw new Error('Sample mode requires --sample-output-file');
	}

	const raw = fs.readFileSync(options.sampleOutputFile, 'utf8');
	const parsed = JSON.parse(raw) as { metrics: Record<string, unknown> };
	fs.writeFileSync(
		options.sampleOutputFile,
		JSON.stringify({ durationMs: performance.now() - beforeMs, metrics: parsed.metrics }),
		'utf8'
	);
}

async function executeWorkflowScenario(
	scenario: BenchmarkScenario<WorkflowScenarioParams>,
	z3Init: Awaited<ReturnType<typeof init>>
): Promise<Record<string, unknown>> {
	const z3 = z3Init.Context('main');
	const idFactory = new IdFactory();
	const guidelines: ExpandedGuideline[] = [];
	let totalRecommendations = 0;
	let totalNodes = 0;
	let totalEdges = 0;
	let theoreticalPathCount = 0;

	for (let workflowIndex = 0; workflowIndex < scenario.params.workflowCount; workflowIndex++) {
		const guidelineId = idFactory.guidelineId();
		const built = buildBranchingWorkflow(scenario.params, idFactory, workflowIndex, guidelineId);
		guidelines.push(createGuideline(guidelineId, built.recommendations, built.workflow));
		totalRecommendations += built.recommendations.length;
		totalNodes += built.workflow.nodes.length;
		totalEdges += built.workflow.edges.length;
		theoreticalPathCount += built.pathCount;
	}

	const analysis = await analyseWorkflows(guidelines, z3);

	return {
		guidelineCount: guidelines.length,
		totalRecommendations,
		totalNodes,
		totalEdges,
		theoreticalPathCount,
		choiceExclusivePairs: analysis.choiceExclusivePairs.size,
		canCoOccurPairs: analysis.canCoOccurPairs.size
	};
}

async function executePathScenario(
	scenario: BenchmarkScenario<PathScenarioParams>,
	z3Init: Awaited<ReturnType<typeof init>>
): Promise<Record<string, unknown>> {
	const z3 = z3Init.Context('main');
	const idFactory = new IdFactory();
	const left = buildConditionChainWorkflow(
		scenario.params.pathLength,
		scenario.params.conditionsPerEdge,
		true,
		0,
		idFactory
	);
	const right = buildConditionChainWorkflow(
		scenario.params.pathLength,
		scenario.params.conditionsPerEdge,
		scenario.params.compatible,
		1,
		idFactory
	);

	const leftIndex = buildWorkflowIndex(left.workflow);
	const rightIndex = buildWorkflowIndex(right.workflow);
	const collectLeftStart = performance.now();
	const leftConditions = collectPathConditions(leftIndex);
	const collectLeftMs = performance.now() - collectLeftStart;

	const collectRightStart = performance.now();
	const rightConditions = collectPathConditions(rightIndex);
	const collectRightMs = performance.now() - collectRightStart;

	const leftPathConditions = leftConditions.get(left.recommendationId);
	const rightPathConditions = rightConditions.get(right.recommendationId);
	if (!leftPathConditions || !rightPathConditions) {
		throw new Error('Expected path conditions for both synthetic workflows');
	}

	const compatibilityStart = performance.now();
	const compatible = await checkPathConditionsCompatible(
		z3,
		leftPathConditions,
		rightPathConditions
	);
	const compatibilityMs = performance.now() - compatibilityStart;

	if (compatible !== scenario.params.compatible) {
		throw new Error(`Expected compatibility=${scenario.params.compatible}, got ${compatible}`);
	}

	return {
		leftPathCount: leftPathConditions.paths.length,
		rightPathCount: rightPathConditions.paths.length,
		leftPathLength: leftPathConditions.paths[0]?.length ?? 0,
		rightPathLength: rightPathConditions.paths[0]?.length ?? 0,
		collectLeftMs,
		collectRightMs,
		compatibilityMs,
		compatible
	};
}

function defaultSweepPlan(plan: PlanName): SweepPlanStep[] {
	if (plan === 'auto-smoke') {
		return [
			{
				name: 'interaction-scale-recommendations',
				suite: 'interaction',
				sweepParam: 'recommendationCount',
				values: ['8', '12', '16'],
				setValues: {
					targetInteractions: '6',
					fillerNodesPerTransition: '1',
					workload: 'repetition'
				}
			},
			{
				name: 'interaction-scale-subsumptions-sqlite',
				suite: 'interaction',
				sweepParam: 'targetInteractions',
				values: ['4', '8', '12'],
				setValues: {
					fillerNodesPerTransition: '1',
					workload: 'subsumption'
				},
				optionOverrides: {
					snomedMode: 'sqlite-nocache'
				}
			},
			{
				name: 'workflow-scale-decision-depth',
				suite: 'workflow',
				sweepParam: 'decisionDepth',
				values: ['1', '2', '3'],
				setValues: {
					workflowCount: '2',
					branchFactor: '2',
					segmentLength: '2',
					conditionsPerEdge: '2',
					compatibilityMode: 'compatible'
				}
			},
			{
				name: 'path-scale-conditions',
				suite: 'path',
				sweepParam: 'conditionsPerEdge',
				values: ['1', '2', '4'],
				setValues: {
					pathLength: '4',
					compatible: 'false'
				}
			}
		];
	}

	return [
		{
			name: 'interaction-scale-recommendations',
			suite: 'interaction',
			sweepParam: 'recommendationCount',
			values: ['10', '20', '30', '40', '50', '80', '100'],
			setValues: {
				targetInteractions: '10',
				fillerNodesPerTransition: '2',
				workload: 'repetition'
			}
		},
		{
			name: 'interaction-scale-interactions',
			suite: 'interaction',
			sweepParam: 'targetInteractions',
			values: ['0', '10', '20', '30', '40', '50', '80', '100'],
			setValues: {
				fillerNodesPerTransition: '2',
				workload: 'repetition'
			}
		},
		{
			name: 'interaction-scale-workflow-size',
			suite: 'interaction',
			sweepParam: 'fillerNodesPerTransition',
			values: ['0', '2', '5', '10', '20', '40'],
			setValues: {
				recommendationCount: '10',
				targetInteractions: '20',
				workload: 'repetition'
			}
		},
		{
			name: 'interaction-scale-subsumptions-sqlite',
			suite: 'interaction',
			sweepParam: 'targetInteractions',
			values: ['0', '10', '20', '30', '40', '50', '80', '100'],
			setValues: {
				fillerNodesPerTransition: '2',
				workload: 'subsumption'
			},
			optionOverrides: {
				snomedMode: 'sqlite-nocache'
			}
		},
		{
			name: 'workflow-scale-workflow-count',
			suite: 'workflow',
			sweepParam: 'workflowCount',
			values: ['1', '2', '4', '8', '10'],
			setValues: {
				decisionDepth: '2',
				branchFactor: '2',
				segmentLength: '5',
				conditionsPerEdge: '2',
				compatibilityMode: 'compatible'
			}
		},
		{
			name: 'workflow-scale-decision-depth',
			suite: 'workflow',
			sweepParam: 'decisionDepth',
			values: ['1', '2', '3', '4', '5', '6'],
			setValues: {
				workflowCount: '2',
				branchFactor: '3',
				segmentLength: '5',
				conditionsPerEdge: '2',
				compatibilityMode: 'compatible'
			}
		},
		{
			name: 'workflow-scale-branch-factor',
			suite: 'workflow',
			sweepParam: 'branchFactor',
			values: ['2', '3', '4', '5', '6'],
			setValues: {
				workflowCount: '2',
				decisionDepth: '2',
				segmentLength: '5',
				conditionsPerEdge: '2',
				compatibilityMode: 'compatible'
			}
		},
		{
			name: 'path-scale-path-length',
			suite: 'path',
			sweepParam: 'pathLength',
			values: ['1', '2', '4', '8', '16', '32'],
			setValues: {
				conditionsPerEdge: '2',
				compatible: 'true'
			}
		},
		{
			name: 'path-scale-conditions',
			suite: 'path',
			sweepParam: 'conditionsPerEdge',
			values: ['1', '2', '4', '8', '12'],
			setValues: {
				pathLength: '8',
				compatible: 'false'
			}
		}
	];
}

function node(
	id: string,
	type: WorkflowNode['type'],
	data: Record<string, unknown> = {}
): WorkflowNode {
	return { id, type, position: { x: 0, y: 0 }, data };
}

function edge(
	id: string,
	source: string,
	target: string,
	data?: Record<string, unknown>
): WorkflowEdge {
	return { id, source, target, data };
}

function recommendationNode(
	id: string,
	recommendationId: number,
	actionType: 'Start' | 'Stop' | 'Give' = 'Start'
): WorkflowNode {
	return node(id, 'recommendation', {
		recommendationId,
		actionType,
		displayName: `Rec ${recommendationId}`
	});
}

function conditionEdge(
	id: string,
	source: string,
	target: string,
	conditionGroup: ConditionGroup,
	isDefault = false
): WorkflowEdge {
	return edge(id, source, target, {
		constraint: { isDefault, conditionGroup }
	});
}

function createRecommendation(
	id: number,
	guidelineId: number,
	action: string,
	contributions: ContributionWithTransition[] = []
): RecommendationWithContributions {
	const timestamp = new Date();
	return {
		id,
		createdAt: timestamp,
		updatedAt: timestamp,
		action,
		actionPrefix: 'Take',
		strength: RecommendationStrength.SHOULD,
		guidelineId,
		contributions
	} as RecommendationWithContributions;
}

function createGuideline(
	id: number,
	recommendations: RecommendationWithContributions[],
	workflow: WorkflowData | null
): ExpandedGuideline {
	const timestamp = new Date();
	return {
		id,
		title: `Guideline ${id}`,
		description: null,
		snomedCode: null,
		createdAt: timestamp,
		updatedAt: timestamp,
		public: false,
		userId: 'benchmark-user',
		workflow: workflow as unknown as ExpandedGuideline['workflow'],
		recommendations
	} as ExpandedGuideline;
}

function buildLinearWorkflow(
	recommendationIds: number[],
	fillerNodesPerTransition: number
): WorkflowData {
	const nodes: WorkflowNode[] = [node('start', 'start')];
	const edges: WorkflowEdge[] = [];
	let previousNodeId = 'start';
	let edgeIndex = 0;
	let fillerIndex = 0;

	for (const recommendationId of recommendationIds) {
		for (let i = 0; i < fillerNodesPerTransition; i++) {
			const fillerId = `p${fillerIndex++}`;
			nodes.push(node(fillerId, 'pause'));
			edges.push(edge(`e${edgeIndex++}`, previousNodeId, fillerId));
			previousNodeId = fillerId;
		}

		const recNodeId = `r${recommendationId}`;
		nodes.push(recommendationNode(recNodeId, recommendationId));
		edges.push(edge(`e${edgeIndex++}`, previousNodeId, recNodeId));
		previousNodeId = recNodeId;
	}

	return { nodes, edges };
}

function buildConditionGroup(
	label: string,
	conditionsPerEdge: number,
	compatibilityMode: CompatibilityMode,
	guidelineIndex: number,
	edgeSeed: number
): ConditionGroup {
	const conditions: Condition[] = [];
	const bandBase = compatibilityMode === 'compatible' ? 20 : guidelineIndex * 1000 + 20;

	if (conditionsPerEdge >= 1) {
		conditions.push({
			type: 'age_check',
			operator: 'between',
			ageMin: bandBase,
			ageMax: bandBase + 50
		});
	}

	if (conditionsPerEdge >= 2) {
		conditions.push({
			type: 'code_check',
			snomedCode: `code_${label}_${edgeSeed}`,
			snomedDisplay: `Code ${label} ${edgeSeed}`,
			has: true
		});
	}

	if (conditionsPerEdge >= 3) {
		conditions.push({
			type: 'numeric_check',
			snomedCode: `numeric_gt_${label}_${edgeSeed}`,
			snomedDisplay: `Numeric GT ${label} ${edgeSeed}`,
			operator: 'gt',
			value: 5
		});
	}

	if (conditionsPerEdge >= 4) {
		conditions.push({
			type: 'numeric_check',
			snomedCode: `numeric_lt_${label}_${edgeSeed}`,
			snomedDisplay: `Numeric LT ${label} ${edgeSeed}`,
			operator: 'lt',
			value: 100
		});
	}

	for (let i = 4; i < conditionsPerEdge; i++) {
		conditions.push({
			type: 'code_check',
			snomedCode: `code_extra_${label}_${edgeSeed}_${i}`,
			snomedDisplay: `Code Extra ${label} ${edgeSeed} ${i}`,
			has: true
		});
	}

	return {
		operator: 'AND',
		conditions
	};
}

function buildBranchingWorkflow(
	params: WorkflowScenarioParams,
	idFactory: IdFactory,
	guidelineIndex: number,
	guidelineId: number
): {
	workflow: WorkflowData;
	recommendations: RecommendationWithContributions[];
	pathCount: number;
} {
	const nodes: WorkflowNode[] = [node('start', 'start')];
	const edges: WorkflowEdge[] = [];
	const recommendations: RecommendationWithContributions[] = [];
	let previousNodeId = 'start';
	let edgeIndex = 0;
	let decisionPathCount = 1;

	for (let level = 0; level < params.decisionDepth; level++) {
		const decisionId = `d${level}`;
		nodes.push(node(decisionId, 'decision'));
		edges.push(edge(`e${edgeIndex++}`, previousNodeId, decisionId));

		const mergeId = `m${level}`;
		nodes.push(node(mergeId, 'pause'));

		for (let branch = 0; branch < params.branchFactor; branch++) {
			let branchPrevId = decisionId;
			const branchLabel = `g${guidelineIndex}_l${level}_b${branch}`;

			for (let segment = 0; segment < params.segmentLength; segment++) {
				const recommendationId = idFactory.recommendationId();
				const recNodeId = `r${recommendationId}`;
				nodes.push(recommendationNode(recNodeId, recommendationId));

				if (segment === 0) {
					edges.push(
						conditionEdge(
							`e${edgeIndex++}`,
							branchPrevId,
							recNodeId,
							buildConditionGroup(
								branchLabel,
								params.conditionsPerEdge,
								params.compatibilityMode,
								guidelineIndex,
								level * params.branchFactor + branch
							)
						)
					);
				} else {
					edges.push(edge(`e${edgeIndex++}`, branchPrevId, recNodeId));
				}

				recommendations.push(
					createRecommendation(recommendationId, guidelineId, `branch_action_${recommendationId}`)
				);
				branchPrevId = recNodeId;
			}

			edges.push(edge(`e${edgeIndex++}`, branchPrevId, mergeId));
		}

		decisionPathCount *= params.branchFactor;
		previousNodeId = mergeId;
	}

	return {
		workflow: { nodes, edges },
		recommendations,
		pathCount: decisionPathCount
	};
}

function buildConditionChainWorkflow(
	pathLength: number,
	conditionsPerEdge: number,
	compatible: boolean,
	guidelineIndex: number,
	idFactory: IdFactory
): { workflow: WorkflowData; recommendationId: number } {
	const nodes: WorkflowNode[] = [node('start', 'start')];
	const edges: WorkflowEdge[] = [];
	let edgeIndex = 0;
	const recommendationId = idFactory.recommendationId();
	const recNodeId = `r${recommendationId}`;

	if (pathLength === 0) {
		nodes.push(recommendationNode(recNodeId, recommendationId));
		edges.push(edge(`e${edgeIndex++}`, 'start', recNodeId));
	} else {
		for (let level = 0; level < pathLength; level++) {
			nodes.push(node(`d${level}`, 'decision'));
		}

		nodes.push(recommendationNode(recNodeId, recommendationId));
		edges.push(edge(`e${edgeIndex++}`, 'start', 'd0'));

		const compatibilityMode: CompatibilityMode = compatible ? 'compatible' : 'disjoint';
		for (let level = 0; level < pathLength; level++) {
			const sourceId = `d${level}`;
			const targetId = level === pathLength - 1 ? recNodeId : `d${level + 1}`;
			edges.push(
				conditionEdge(
					`e${edgeIndex++}`,
					sourceId,
					targetId,
					buildConditionGroup(
						`path_${guidelineIndex}_${level}`,
						conditionsPerEdge,
						compatibilityMode,
						guidelineIndex,
						level
					)
				)
			);
		}
	}

	return { workflow: { nodes, edges }, recommendationId };
}

function clusterSizesForInteractionTarget(
	recommendationCount: number,
	targetInteractions: number
): number[] {
	if (targetInteractions < 0) {
		throw new Error('targetInteractions must be non-negative');
	}
	if (targetInteractions > choose2(recommendationCount)) {
		throw new Error(
			`targetInteractions=${targetInteractions} exceeds maximum ${choose2(recommendationCount)}`
		);
	}
	if (targetInteractions === 0) {
		return Array.from({ length: recommendationCount }, () => 1);
	}

	const clusterOptions: Array<{ size: number; pairs: number }> = [];
	for (let size = 2; choose2(size) <= targetInteractions; size++) {
		clusterOptions.push({ size, pairs: choose2(size) });
	}

	const dp = Array<number>(targetInteractions + 1).fill(Number.POSITIVE_INFINITY);
	const previous = Array<number>(targetInteractions + 1).fill(-1);
	dp[0] = 0;

	for (let pairs = 1; pairs <= targetInteractions; pairs++) {
		for (const option of clusterOptions) {
			if (option.pairs > pairs) break;
			const candidate = dp[pairs - option.pairs] + option.size;
			if (candidate < dp[pairs]) {
				dp[pairs] = candidate;
				previous[pairs] = option.size;
			}
		}
	}

	if (!Number.isFinite(dp[targetInteractions])) {
		throw new Error(
			`Cannot realise ${targetInteractions} interactions with ${recommendationCount} recommendations`
		);
	}

	if (dp[targetInteractions] > recommendationCount) {
		throw new Error(
			`Cannot realise ${targetInteractions} interactions with ${recommendationCount} recommendations`
		);
	}

	const clusterSizes: number[] = [];
	let remainingPairs = targetInteractions;
	while (remainingPairs > 0) {
		const size = previous[remainingPairs];
		if (size <= 0) {
			throw new Error(`Failed to reconstruct cluster sizes for ${targetInteractions} interactions`);
		}
		clusterSizes.push(size);
		remainingPairs -= choose2(size);
	}

	const usedRecommendations = sumCounts(clusterSizes);
	for (let i = usedRecommendations; i < recommendationCount; i++) {
		clusterSizes.push(1);
	}

	return clusterSizes;
}

function buildInteractionBenchmarkInput(
	params: InteractionScenarioParams,
	idFactory: IdFactory
): { guidelines: ExpandedGuideline[]; expectedInteractions: number; workflowNodeCount: number } {
	if (
		params.workload === 'subsumption' ||
		params.recommendationCount === params.targetInteractions + 1
	) {
		return buildSubsumptionInteractionBenchmarkInput(params, idFactory);
	}

	const guidelineId = idFactory.guidelineId();
	const clusterSizes = clusterSizesForInteractionTarget(
		params.recommendationCount,
		params.targetInteractions
	);

	const recommendations: RecommendationWithContributions[] = [];
	const recommendationIds: number[] = [];
	let actionIndex = 0;

	for (const clusterSize of clusterSizes) {
		const action =
			clusterSize === 1 ? `action_unique_${actionIndex++}` : `action_repeat_${actionIndex++}`;
		for (let i = 0; i < clusterSize; i++) {
			const recommendationId = idFactory.recommendationId();
			recommendations.push(createRecommendation(recommendationId, guidelineId, action));
			recommendationIds.push(recommendationId);
		}
	}

	const workflow = buildLinearWorkflow(recommendationIds, params.fillerNodesPerTransition);
	const expectedInteractions = clusterSizes.reduce((total, size) => total + choose2(size), 0);

	return {
		guidelines: [createGuideline(guidelineId, recommendations, workflow)],
		expectedInteractions,
		workflowNodeCount: workflow.nodes.length
	};
}

function buildSubsumptionInteractionBenchmarkInput(
	params: InteractionScenarioParams,
	idFactory: IdFactory
): { guidelines: ExpandedGuideline[]; expectedInteractions: number; workflowNodeCount: number } {
	const guidelineId = idFactory.guidelineId();
	const analgesicCode = '373265006';
	const paracetamolCode = '387517004';
	const branchActionCode = params.workload === 'subsumption' ? paracetamolCode : analgesicCode;
	const targetInteractions = params.targetInteractions;
	const fillerNodesPerTransition = params.fillerNodesPerTransition;

	const analgesicRecommendationId = idFactory.recommendationId();
	const recommendations: RecommendationWithContributions[] = [
		createRecommendation(analgesicRecommendationId, guidelineId, analgesicCode)
	];

	const nodes: WorkflowNode[] = [node('start', 'start')];
	const edges: WorkflowEdge[] = [];
	let edgeIndex = 0;
	let fillerIndex = 0;
	let previousNodeId = 'start';

	for (let i = 0; i < fillerNodesPerTransition; i++) {
		const fillerId = `p${fillerIndex++}`;
		nodes.push(node(fillerId, 'pause'));
		edges.push(edge(`e${edgeIndex++}`, previousNodeId, fillerId));
		previousNodeId = fillerId;
	}

	const analgesicNodeId = `r${analgesicRecommendationId}`;
	nodes.push(recommendationNode(analgesicNodeId, analgesicRecommendationId));
	edges.push(edge(`e${edgeIndex++}`, previousNodeId, analgesicNodeId));

	if (targetInteractions === 0) {
		return {
			guidelines: [createGuideline(guidelineId, recommendations, { nodes, edges })],
			expectedInteractions: 0,
			workflowNodeCount: nodes.length
		};
	}

	const choiceNodeId = 'choice0';
	nodes.push(node(choiceNodeId, 'choice'));
	edges.push(edge(`e${edgeIndex++}`, analgesicNodeId, choiceNodeId));

	for (let branch = 0; branch < targetInteractions; branch++) {
		let branchPreviousNodeId = choiceNodeId;
		for (let i = 0; i < fillerNodesPerTransition; i++) {
			const fillerId = `bp${branch}_${i}`;
			nodes.push(node(fillerId, 'pause'));
			edges.push(edge(`e${edgeIndex++}`, branchPreviousNodeId, fillerId));
			branchPreviousNodeId = fillerId;
		}

		const recommendationId = idFactory.recommendationId();
		const recNodeId = `r${recommendationId}`;
		recommendations.push(createRecommendation(recommendationId, guidelineId, branchActionCode));
		nodes.push(recommendationNode(recNodeId, recommendationId));
		edges.push(edge(`e${edgeIndex++}`, branchPreviousNodeId, recNodeId));
	}

	return {
		guidelines: [createGuideline(guidelineId, recommendations, { nodes, edges })],
		expectedInteractions: targetInteractions,
		workflowNodeCount: nodes.length
	};
}

function validateInteractionScenarioParams(
	params: InteractionScenarioParams,
	options: CliOptions
): void {
	if (params.workload === 'subsumption' && options.snomedMode === 'equivalent') {
		throw new Error(
			`Subsumption workload requires --snomed-mode sqlite-nocache or sqlite-cache; current mode is '${options.snomedMode}'`
		);
	}
}

function interactionScenarios(
	_mode: RunMode,
	options: CliOptions
): BenchmarkScenario<InteractionScenarioParams>[] {
	return createSweptScenarios(
		'interaction',
		normaliseInteractionParams({
			recommendationCount: 10,
			targetInteractions: 10,
			fillerNodesPerTransition: 2,
			workload: 'repetition'
		}),
		options,
		applyInteractionParam
	);
}

function workflowScenarios(
	_mode: RunMode,
	options: CliOptions
): BenchmarkScenario<WorkflowScenarioParams>[] {
	return createSweptScenarios(
		'workflow',
		{
			workflowCount: 2,
			decisionDepth: 2,
			branchFactor: 2,
			segmentLength: 4,
			conditionsPerEdge: 2,
			compatibilityMode: 'compatible'
		},
		options,
		applyWorkflowParam
	);
}

function pathScenarios(
	_mode: RunMode,
	options: CliOptions
): BenchmarkScenario<PathScenarioParams>[] {
	return createSweptScenarios(
		'path',
		{
			pathLength: 5,
			conditionsPerEdge: 2,
			compatible: true
		},
		options,
		applyPathParam
	);
}

async function runMeasuredScenario<TParams, TMetrics extends Record<string, unknown>>(
	logger: JsonlLogger,
	scenario: BenchmarkScenario<TParams>,
	options: CliOptions,
	fn: () => Promise<TMetrics>
): Promise<void> {
	for (let warmupIteration = 0; warmupIteration < options.warmup; warmupIteration++) {
		await fn();
		if (options.gcBetweenRuns && typeof global.gc === 'function') {
			global.gc();
		}
	}

	const durations: number[] = [];
	let lastMetrics: TMetrics | null = null;

	for (let iteration = 1; iteration <= options.repeats; iteration++) {
		const startedAt = new Date().toISOString();
		const beforeMs = performance.now();
		const metrics = await fn();
		const durationMs = performance.now() - beforeMs;
		const heapUsedBytes = process.memoryUsage().heapUsed;

		durations.push(durationMs);
		lastMetrics = metrics;
		logger.write({
			event: 'sample',
			runId: logger.runId,
			suite: scenario.suite,
			scenario: scenario.name,
			params: scenario.params as unknown as Record<string, unknown>,
			iteration,
			startedAt,
			durationMs,
			heapUsedBytes,
			metrics
		});

		console.log(
			`[${scenario.suite}] ${scenario.name} iteration ${iteration}/${options.repeats}: ${durationMs.toFixed(2)} ms`
		);

		if (options.gcBetweenRuns && typeof global.gc === 'function') {
			global.gc();
		}
	}

	const summary = summariseDurations(durations);
	logger.write({
		event: 'summary',
		runId: logger.runId,
		suite: scenario.suite,
		scenario: scenario.name,
		params: scenario.params as unknown as Record<string, unknown>,
		summary,
		metrics: lastMetrics
	});

	const sweepParam = options.sweepParam ?? '';
	const paramsObject = scenario.params as Record<string, unknown>;
	const rawSweepValue = sweepParam ? paramsObject[sweepParam] : undefined;
	logger.appendSummaryRow({
		runId: logger.runId,
		suite: scenario.suite,
		scenario: scenario.name,
		sweepParam,
		sweepValue: rawSweepValue === undefined ? '' : String(rawSweepValue),
		paramsJson: JSON.stringify(paramsObject),
		avgMs: formatMs(summary.avgMs),
		minMs: formatMs(summary.minMs),
		maxMs: formatMs(summary.maxMs),
		p50Ms: formatMs(summary.p50Ms),
		p95Ms: formatMs(summary.p95Ms),
		metricsJson: JSON.stringify(lastMetrics ?? {})
	});
}

async function runSuiteByName(
	suite: Exclude<SuiteName, 'all'>,
	logger: JsonlLogger,
	options: CliOptions
): Promise<void> {
	const z3Init = await init();
	configureZ3ForBenchmarks(z3Init, options);

	try {
		switch (suite) {
			case 'interaction':
				await runInteractionSuite(logger, options, z3Init);
				break;
			case 'workflow':
				await runWorkflowSuite(logger, options, z3Init);
				break;
			case 'path':
				await runPathSuite(logger, options, z3Init);
				break;
		}
	} finally {
		z3Init.em.PThread.terminateAllThreads();
	}
}

async function runPlan(logger: JsonlLogger, options: CliOptions): Promise<void> {
	const steps = defaultSweepPlan(options.plan);
	for (const step of steps) {
		const stepOptions = withOverrides(options, {
			suite: step.suite,
			sweepParam: step.sweepParam,
			sweepValues: step.values,
			setValues: step.setValues,
			...step.optionOverrides
		});

		logger.write({
			event: 'plan_step_start',
			runId: logger.runId,
			plan: options.plan,
			step: step.name,
			suite: step.suite,
			sweepParam: step.sweepParam,
			values: step.values,
			setValues: step.setValues,
			optionOverrides: step.optionOverrides,
			startedAt: new Date().toISOString()
		});

		console.log(`[plan] ${step.name}: sweep ${step.sweepParam} over ${step.values.join(', ')}`);

		try {
			await runSuiteByName(step.suite, logger, stepOptions);

			logger.write({
				event: 'plan_step_end',
				runId: logger.runId,
				plan: options.plan,
				step: step.name,
				status: 'completed',
				finishedAt: new Date().toISOString()
			});
		} catch (error) {
			logger.write({
				event: 'plan_step_end',
				runId: logger.runId,
				plan: options.plan,
				step: step.name,
				status: 'failed',
				message: error instanceof Error ? error.message : String(error),
				stack: error instanceof Error ? error.stack : undefined,
				finishedAt: new Date().toISOString()
			});

			console.error(
				`[plan] step failed and will be skipped: ${step.name}: ${error instanceof Error ? error.message : String(error)}`
			);
		}
	}
}

function createInteractionServiceWithSnomed(
	z3Init: Awaited<ReturnType<typeof init>>,
	snomedLookup: SnomedLookup
): InteractionService {
	const service = new InteractionService(
		snomedLookup as never,
		new RepetitionInteractionRule(),
		new RecommendationContradictionInteractionRule(),
		new ContributionContradictionInteractionRule(),
		new DivergentInteractionRule(),
		new AlternativeInteractionRule(),
		new RepairableInteractionRule(),
		new SideEffectInteractionRule()
	);
	(service as unknown as { z3Promise: Promise<Awaited<ReturnType<typeof init>>> }).z3Promise =
		Promise.resolve(z3Init);
	return service;
}

async function runInteractionSuite(
	logger: JsonlLogger,
	options: CliOptions,
	z3Init: Awaited<ReturnType<typeof init>>
): Promise<void> {
	const snomedLookup = createSnomedLookup(options);
	const service = createInteractionServiceWithSnomed(z3Init, snomedLookup);

	try {
		for (const scenario of selectScenarios(interactionScenarios(options.mode, options), options)) {
			validateInteractionScenarioParams(scenario.params, options);
			await runMeasuredScenario(logger, scenario, options, async () => {
				const idFactory = new IdFactory();
				const input = buildInteractionBenchmarkInput(scenario.params, idFactory);
				const result = await service.findAll(input.guidelines);
				const actualInteractions = totalInteractions(result);
				const repetitionInteractions = result.repetition?.length ?? 0;
				const subsumptionInteractions =
					repetitionInteractions + (result.recommendation_contradiction?.length ?? 0);

				if (actualInteractions !== input.expectedInteractions) {
					throw new Error(
						`Expected ${input.expectedInteractions} interactions, got ${actualInteractions}`
					);
				}

				return {
					expectedInteractions: input.expectedInteractions,
					actualInteractions,
					repetitionInteractions,
					subsumptionInteractions,
					workflowNodeCount: input.workflowNodeCount,
					recommendationCount: scenario.params.recommendationCount,
					workload: scenario.params.workload,
					snomedMode: options.snomedMode,
					ruleCount: Object.keys(result).length
				};
			});
		}
	} finally {
		snomedLookup.close?.();
	}
}

async function runWorkflowSuite(
	logger: JsonlLogger,
	options: CliOptions,
	z3Init: Awaited<ReturnType<typeof init>>
): Promise<void> {
	const scenarios = selectScenarios(workflowScenarios(options.mode, options), options);

	for (const scenario of scenarios) {
		if (options.childMode) {
			await runMeasuredScenario(logger, scenario, options, async () =>
				executeWorkflowScenario(scenario, z3Init)
			);
			continue;
		}

		await runMeasuredScenarioInChildProcess(logger, scenario, options);
	}
}

async function runPathSuite(
	logger: JsonlLogger,
	options: CliOptions,
	z3Init: Awaited<ReturnType<typeof init>>
): Promise<void> {
	const scenarios = selectScenarios(pathScenarios(options.mode, options), options);

	for (const scenario of scenarios) {
		if (options.childMode) {
			await runMeasuredScenario(logger, scenario, options, async () =>
				executePathScenario(scenario, z3Init)
			);
			continue;
		}

		await runMeasuredScenarioInChildProcess(logger, scenario, options);
	}
}

async function main(): Promise<void> {
	const options = parseArgs(process.argv.slice(2));
	if (options.sampleMode) {
		await measureAndWriteSampleResult(options);
		return;
	}

	const logger = createLogger(options);

	if (!options.childMode) {
		console.log(`Writing benchmark results to ${logger.filePath}`);
		console.log(`Writing benchmark summaries to ${logger.summaryCsvPath}`);
	}

	try {
		if (options.plan !== 'none') {
			await runPlan(logger, options);
		} else {
			if (!options.childMode) {
				throw new Error('Top-level benchmark runs must use --plan auto or --plan auto-smoke');
			}

			if (options.suite === 'interaction') {
				await runSuiteByName('interaction', logger, options);
			} else if (options.suite === 'workflow') {
				await runSuiteByName('workflow', logger, options);
			} else if (options.suite === 'path') {
				await runSuiteByName('path', logger, options);
			} else {
				throw new Error(`Unsupported suite '${options.suite}' for internal benchmark run`);
			}
		}
	} catch (error) {
		logger.write({
			event: 'run_error',
			runId: logger.runId,
			message: error instanceof Error ? error.message : String(error),
			stack: error instanceof Error ? error.stack : undefined,
			failedAt: new Date().toISOString()
		});
		throw error;
	} finally {
		logger.finish();
	}
}

void main();
