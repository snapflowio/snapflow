/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SandboxTerminationReason } from '@snapflow/schemas/sandbox/enums/sandbox-termination-reason.enum';
import type { Sandbox } from '../../sandbox/entities/sandbox.entity';
import { SandboxState } from '../../sandbox/enums/sandbox-state.enum';
import { TEMPLATE_DEPLOYMENT_RECONCILE } from '../constants/template-deployment.constants';
import {
	TEMPLATE_DEPLOYMENT_FAILURE,
	type TemplateDeploymentFailure,
} from '../enums/template-deployment-failure.enum';
import {
	TEMPLATE_DEPLOYMENT_PHASE,
	type TemplateDeploymentPhase,
} from '../enums/template-deployment-phase.enum';

export type TemplatePhaseSandbox = Pick<
	Sandbox,
	| 'state'
	| 'workloadReady'
	| 'restartLimitReached'
	| 'terminationReason'
	| 'terminationMessage'
	| 'errorReason'
>;

export interface TemplatePhaseInput {
	readonly phase: TemplateDeploymentPhase;
	readonly phaseChangedAt: Date;
	readonly sandbox: TemplatePhaseSandbox | null;
	readonly externalProbeOk: boolean | null;
	readonly now: Date;
}

export interface TemplateDeploymentFailureDetail {
	readonly code: TemplateDeploymentFailure;
	readonly reason: string;
}

export interface TemplatePhaseOutcome {
	readonly phase: TemplateDeploymentPhase;
	readonly failure: TemplateDeploymentFailureDetail | null;
}

const PHASE = TEMPLATE_DEPLOYMENT_PHASE;

const PROVISIONING_STATES: ReadonlySet<SandboxState> = new Set([
	SandboxState.CREATING,
	SandboxState.RESTORING,
	SandboxState.PENDING_BUILD,
	SandboxState.PENDING_PLACEMENT,
	SandboxState.BUILDING_SNAPSHOT,
	SandboxState.STARTING,
	SandboxState.RESUMING,
]);

const STOPPED_STATES: ReadonlySet<SandboxState> = new Set([
	SandboxState.STOPPED,
	SandboxState.STOPPING,
	SandboxState.ARCHIVED,
	SandboxState.ARCHIVING,
	SandboxState.PAUSED,
	SandboxState.PAUSING,
]);

const REACHABLE_PHASES: ReadonlySet<TemplateDeploymentPhase> = new Set([
	PHASE.READY,
	PHASE.UNREACHABLE,
]);

const ERRORED_STATES: ReadonlySet<SandboxState> = new Set([
	SandboxState.ERROR,
	SandboxState.BUILD_FAILED,
]);

const GONE_STATES: ReadonlySet<SandboxState> = new Set([
	SandboxState.DESTROYED,
	SandboxState.DESTROYING,
]);

const WORKLOAD_FAILURE_REASONS: ReadonlySet<SandboxTerminationReason> = new Set(
	[
		SandboxTerminationReason.FAILED,
		SandboxTerminationReason.OOM_KILLED,
		SandboxTerminationReason.CRASHED,
	]
);

const RESTART_LIMIT_REASON =
	'The app kept crashing and reached its restart limit.';

const WORKLOAD_FAILED_REASON = 'The app exited with an error.';

function outcome(
	phase: TemplateDeploymentPhase,
	failure: TemplateDeploymentFailureDetail | null = null
): TemplatePhaseOutcome {
	return { phase, failure };
}

function failed(
	code: TemplateDeploymentFailure,
	reason: string
): TemplatePhaseOutcome {
	return outcome(PHASE.FAILED, { code, reason });
}

function startedPhase(input: TemplatePhaseInput): TemplatePhaseOutcome {
	const sandbox = input.sandbox;
	if (!sandbox?.workloadReady) return outcome(PHASE.STARTING);
	if (input.externalProbeOk === true) return outcome(PHASE.READY);
	if (REACHABLE_PHASES.has(input.phase)) return outcome(PHASE.UNREACHABLE);
	const starting =
		input.phase === PHASE.STARTING &&
		input.now.getTime() - input.phaseChangedAt.getTime() <
			TEMPLATE_DEPLOYMENT_RECONCILE.probeGraceMilliseconds;
	return outcome(starting ? PHASE.STARTING : PHASE.UNREACHABLE);
}

function stoppedPhase(sandbox: TemplatePhaseSandbox): TemplatePhaseOutcome {
	if (sandbox.restartLimitReached) {
		return failed(
			TEMPLATE_DEPLOYMENT_FAILURE.RESTART_LIMIT_REACHED,
			sandbox.terminationMessage ?? RESTART_LIMIT_REASON
		);
	}
	if (
		sandbox.terminationReason !== null &&
		WORKLOAD_FAILURE_REASONS.has(sandbox.terminationReason)
	) {
		return failed(
			TEMPLATE_DEPLOYMENT_FAILURE.WORKLOAD_FAILED,
			sandbox.terminationMessage ?? WORKLOAD_FAILED_REASON
		);
	}
	return outcome(PHASE.STOPPED);
}

export function needsExternalProbe(
	sandbox: TemplatePhaseSandbox | null
): boolean {
	return sandbox?.state === SandboxState.STARTED && sandbox.workloadReady;
}

export function deriveTemplateDeploymentPhase(
	input: TemplatePhaseInput
): TemplatePhaseOutcome {
	const { sandbox } = input;
	if (!sandbox || GONE_STATES.has(sandbox.state)) {
		return failed(
			TEMPLATE_DEPLOYMENT_FAILURE.SANDBOX_DELETED,
			'The sandbox of the deployment was deleted. Delete the deployment.'
		);
	}
	if (ERRORED_STATES.has(sandbox.state)) {
		return failed(
			TEMPLATE_DEPLOYMENT_FAILURE.SANDBOX_FAILED,
			sandbox.errorReason ?? 'The sandbox of the deployment failed.'
		);
	}
	if (sandbox.state === SandboxState.STARTED) return startedPhase(input);
	if (STOPPED_STATES.has(sandbox.state)) return stoppedPhase(sandbox);
	if (PROVISIONING_STATES.has(sandbox.state)) {
		return outcome(
			input.phase === PHASE.PROVISIONING ? PHASE.PROVISIONING : PHASE.STARTING
		);
	}
	if (sandbox.state === SandboxState.MACHINE_UNAVAILABLE) {
		return outcome(PHASE.UNREACHABLE);
	}
	return outcome(input.phase);
}
