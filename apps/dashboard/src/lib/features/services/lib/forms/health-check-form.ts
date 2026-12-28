/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type ContainerHealthCheck,
	type ContainerRestartPolicy,
	ContainerRestartPolicyKind,
} from '@snapflow/api-client';
import {
	formatCommandWords,
	parseCommandWords,
	SHELL_SYNTAX_MESSAGE,
} from '@snapflow/schemas/common/utils/command-words.util';
import { WORKLOAD_LIMITS } from '@snapflow/schemas/workload/constants/workload.constants';
import * as z from 'zod';
import {
	parseWholeNumber,
	toOptionalNumber,
	wholeNumberText,
} from '#lib/utils/format.ts';
import { portText } from './port-field.ts';

export const HealthCheckType = {
	Automatic: 'automatic',
	Http: 'http',
	Command: 'exec',
	Tcp: 'tcp',
} as const;

export type HealthCheckType =
	(typeof HealthCheckType)[keyof typeof HealthCheckType];

export const HEALTH_CHECK_TYPE_OPTIONS = [
	{ value: HealthCheckType.Automatic, label: 'Automatic' },
	{ value: HealthCheckType.Http, label: 'HTTP request' },
	{ value: HealthCheckType.Command, label: 'Command' },
	{ value: HealthCheckType.Tcp, label: 'TCP connection' },
];

const DEFAULT_CHECK = {
	path: '/',
	intervalSeconds: 30,
	timeoutSeconds: 10,
	retries: 3,
	startPeriodSeconds: 30,
	startIntervalSeconds: 5,
} as const;
const PATH_PREFIX = '/';
const AUTOMATIC_CHECK_FALLBACK =
	"Otherwise the image's own health check is used, or the service counts as ready once it runs.";
const EXIT_CODE_SEPARATOR = /[\s,]+/;

const seconds = (maximum: number, optional = false) =>
	wholeNumberText({
		minimum: 1,
		maximum,
		optional,
		message: `Enter between 1 and ${maximum} seconds`,
	});
const statusText = wholeNumberText({
	minimum: WORKLOAD_LIMITS.minimumExpectedStatus,
	maximum: WORKLOAD_LIMITS.maximumExpectedStatus,
	optional: true,
	message: `Enter a status between ${WORKLOAD_LIMITS.minimumExpectedStatus} and ${WORKLOAD_LIMITS.maximumExpectedStatus}`,
});
const pathText = z
	.string()
	.trim()
	.startsWith(PATH_PREFIX, 'Start the path with /')
	.max(WORKLOAD_LIMITS.probePathLength);

function commandIssue(command: string): string | null {
	const words = parseCommandWords(command);
	if (words === null) return SHELL_SYNTAX_MESSAGE;
	if (words.length === 0) return 'Command is required';
	if (words.length > WORKLOAD_LIMITS.commandArguments) {
		return `Use at most ${WORKLOAD_LIMITS.commandArguments} arguments`;
	}
	return words.some(
		(word) => word === '' || word.length > WORKLOAD_LIMITS.commandArgumentLength
	)
		? `Arguments need 1 to ${WORKLOAD_LIMITS.commandArgumentLength} characters`
		: null;
}

const commandText = z.string().superRefine((command, context) => {
	const message = commandIssue(command);
	if (message) context.addIssue({ code: 'custom', message });
});

const timings = {
	intervalSeconds: seconds(WORKLOAD_LIMITS.probeIntervalSeconds),
	timeoutSeconds: seconds(WORKLOAD_LIMITS.probeIntervalSeconds),
	retries: wholeNumberText({
		minimum: 1,
		maximum: WORKLOAD_LIMITS.probeFailures,
		message: `Enter between 1 and ${WORKLOAD_LIMITS.probeFailures} failures`,
	}),
	startPeriodSeconds: seconds(WORKLOAD_LIMITS.startGraceSeconds, true),
	startIntervalSeconds: seconds(WORKLOAD_LIMITS.probeIntervalSeconds, true),
};
const ignored = z.string();

export const healthCheckFormSchema = z.discriminatedUnion('type', [
	z.object({
		type: z.literal(HealthCheckType.Automatic),
		port: ignored,
		path: ignored,
		expectStatus: ignored,
		command: ignored,
		intervalSeconds: ignored,
		timeoutSeconds: ignored,
		retries: ignored,
		startPeriodSeconds: ignored,
		startIntervalSeconds: ignored,
	}),
	z.object({
		type: z.literal(HealthCheckType.Http),
		port: portText(),
		path: pathText,
		expectStatus: statusText,
		command: ignored,
		...timings,
	}),
	z.object({
		type: z.literal(HealthCheckType.Command),
		port: ignored,
		path: ignored,
		expectStatus: ignored,
		command: commandText,
		...timings,
	}),
	z.object({
		type: z.literal(HealthCheckType.Tcp),
		port: portText(),
		path: ignored,
		expectStatus: ignored,
		command: ignored,
		...timings,
	}),
]);

export function automaticCheckNote(port: number | undefined): string {
	const probe =
		port === undefined
			? 'Probes the port of the first domain over HTTP, or the first TCP port, and the service counts as ready once it answers.'
			: `Probes port ${port} over HTTP, and the service counts as ready once it answers below 500. A port that answers without HTTP also passes.`;
	return `${probe} ${AUTOMATIC_CHECK_FALLBACK}`;
}

export interface HealthCheckFormValues {
	type: HealthCheckType;
	port: string;
	path: string;
	expectStatus: string;
	command: string;
	intervalSeconds: string;
	timeoutSeconds: string;
	retries: string;
	startPeriodSeconds: string;
	startIntervalSeconds: string;
}

export function healthCheckFormValues(
	check: ContainerHealthCheck | null,
	suggestedPort: number | undefined
): HealthCheckFormValues {
	const probe = check?.probe;
	return {
		type: probe?.kind ?? HealthCheckType.Automatic,
		port: String((probe && 'port' in probe ? probe.port : suggestedPort) ?? ''),
		path: probe?.kind === 'http' ? probe.path : DEFAULT_CHECK.path,
		expectStatus: String(
			(probe?.kind === 'http' ? probe.expectStatus : undefined) ?? ''
		),
		command: probe?.kind === 'exec' ? formatCommandWords(probe.command) : '',
		intervalSeconds: String(
			check?.intervalSeconds ?? DEFAULT_CHECK.intervalSeconds
		),
		timeoutSeconds: String(
			check?.timeoutSeconds ?? DEFAULT_CHECK.timeoutSeconds
		),
		retries: String(check?.retries ?? DEFAULT_CHECK.retries),
		startPeriodSeconds: String(
			(check ? check.startPeriodSeconds : DEFAULT_CHECK.startPeriodSeconds) ??
				''
		),
		startIntervalSeconds: String(
			(check
				? check.startIntervalSeconds
				: DEFAULT_CHECK.startIntervalSeconds) ?? ''
		),
	};
}

function healthCheckProbe(
	values: HealthCheckFormValues
): ContainerHealthCheck['probe'] | null {
	const port = Number(values.port);
	switch (values.type) {
		case HealthCheckType.Automatic:
			return null;
		case HealthCheckType.Http:
			return {
				kind: 'http',
				port,
				path: values.path.trim(),
				expectStatus: toOptionalNumber(values.expectStatus),
			};
		case HealthCheckType.Command:
			return { kind: 'exec', command: parseCommandWords(values.command) ?? [] };
		case HealthCheckType.Tcp:
			return { kind: 'tcp', port };
	}
}

export function healthCheckFromForm(
	values: HealthCheckFormValues
): ContainerHealthCheck | null {
	const probe = healthCheckProbe(values);
	return (
		probe && {
			probe,
			intervalSeconds: Number(values.intervalSeconds),
			timeoutSeconds: Number(values.timeoutSeconds),
			retries: Number(values.retries),
			startPeriodSeconds: toOptionalNumber(values.startPeriodSeconds),
			startIntervalSeconds: toOptionalNumber(values.startIntervalSeconds),
		}
	);
}

export const RESTART_POLICY_OPTIONS = [
	{
		value: ContainerRestartPolicyKind.Always,
		label: 'Always',
		hint: 'Restarts the container whenever it exits.',
	},
	{
		value: ContainerRestartPolicyKind.OnFailure,
		label: 'On failure',
		hint: 'Restarts the container when it exits with an error code.',
	},
	{
		value: ContainerRestartPolicyKind.UnlessStopped,
		label: 'Unless stopped',
		hint: 'Restarts the container unless you stopped it.',
	},
	{
		value: ContainerRestartPolicyKind.Never,
		label: 'Never',
		hint: 'Leaves the container stopped after it exits.',
	},
];

function parseExitCodes(text: string): (number | null)[] {
	return text
		.split(EXIT_CODE_SEPARATOR)
		.filter(Boolean)
		.map((code) => parseWholeNumber(code, 1, WORKLOAD_LIMITS.maximumExitCode));
}

const maxRetriesText = wholeNumberText({ optional: true });
const exitCodesText = z
	.string()
	.refine(
		(text) => parseExitCodes(text).every((code) => code !== null),
		`Enter codes between 1 and ${WORKLOAD_LIMITS.maximumExitCode}, separated by commas`
	)
	.refine(
		(text) => parseExitCodes(text).length <= WORKLOAD_LIMITS.restartExitCodes,
		`Enter at most ${WORKLOAD_LIMITS.restartExitCodes} codes`
	);

export const restartPolicyFormSchema = z.discriminatedUnion('kind', [
	z.object({
		kind: z.literal(ContainerRestartPolicyKind.Never),
		maxRetries: ignored,
		exitCodes: ignored,
	}),
	z.object({
		kind: z.enum([
			ContainerRestartPolicyKind.Always,
			ContainerRestartPolicyKind.UnlessStopped,
		]),
		maxRetries: maxRetriesText,
		exitCodes: ignored,
	}),
	z.object({
		kind: z.literal(ContainerRestartPolicyKind.OnFailure),
		maxRetries: maxRetriesText,
		exitCodes: exitCodesText,
	}),
]);

export interface RestartPolicyFormValues {
	kind: ContainerRestartPolicyKind;
	maxRetries: string;
	exitCodes: string;
}

export function restartPolicyFormValues(
	policy: ContainerRestartPolicy | null
): RestartPolicyFormValues {
	return {
		kind: policy?.kind ?? ContainerRestartPolicyKind.Always,
		maxRetries: String(policy?.maxRetries ?? ''),
		exitCodes: policy?.exitCodes?.join(', ') ?? '',
	};
}

export function restartPolicyFromForm({
	kind,
	maxRetries,
	exitCodes,
}: RestartPolicyFormValues): ContainerRestartPolicy {
	const codes = parseExitCodes(exitCodes).filter((code) => code !== null);
	return {
		kind,
		maxRetries:
			kind === ContainerRestartPolicyKind.Never
				? undefined
				: toOptionalNumber(maxRetries),
		exitCodes:
			kind === ContainerRestartPolicyKind.OnFailure && codes.length > 0
				? codes
				: undefined,
	};
}
