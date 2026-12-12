/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { SandboxWorkload } from '@snapflow/schemas/sandbox/schemas/sandbox-workload.schema';
import { TEMPLATE_AUTO_STOP_NEVER } from '@snapflow/schemas/template/constants/template.constants';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import type { TemplateWorkload } from '@snapflow/schemas/template/schemas/template-workload.schema';
import { PlacementKind } from '../../marketplace/enums/placement-kind.enum';
import { DEFAULT_SANDBOX_OS_USER } from '../../sandbox/constants/sandbox.constants';
import type { CreateSandboxDto } from '../../sandbox/dto/create-sandbox.dto';
import type { SandboxPlacementRequestDto } from '../../sandbox/dto/sandbox-placement.dto';
import { SandboxMode } from '../../sandbox/enums/sandbox-mode.enum';
import { VoucherSigningMode } from '../../settlement/enums/voucher-signing-mode.enum';
import {
	BITS_PER_MEGABIT,
	TEMPLATE_AUTO_STOP_DISABLED_MINUTES,
} from '../constants/template-deployment.constants';
import type { TemplateProvisionedVolume } from '../types/template-provisioning.types';
import type { TemplateRuntimeValues } from '../types/template-value-source.types';
import type { TemplateEffectiveResources } from './template-resources.util';

export interface TemplateSandboxInput {
	readonly name: string;
	readonly snapshotName: string;
	readonly manifest: Pick<TemplateManifest, 'workload' | 'network'>;
	readonly runtime: TemplateRuntimeValues;
	readonly resources: TemplateEffectiveResources;
	readonly volumes: readonly TemplateProvisionedVolume[];
	readonly placement: SandboxPlacementRequestDto | undefined;
}

export function templateSandboxWorkload(
	workload: TemplateWorkload
): SandboxWorkload {
	const { autoStop, console, ...sandboxWorkload } = workload;
	return sandboxWorkload;
}

function autoStopInterval(workload: TemplateWorkload): number {
	return workload.autoStop === TEMPLATE_AUTO_STOP_NEVER
		? TEMPLATE_AUTO_STOP_DISABLED_MINUTES
		: workload.autoStop.idleMinutes;
}

export function templatePlacement(
	requested: SandboxPlacementRequestDto | undefined,
	minimumGpuMemoryGiB: number | undefined
): SandboxPlacementRequestDto | undefined {
	const placement: SandboxPlacementRequestDto | undefined =
		requested ??
		(minimumGpuMemoryGiB === undefined
			? undefined
			: { kind: PlacementKind.FLEXIBLE });
	if (!placement) return undefined;
	return {
		...placement,
		...(placement.kind === PlacementKind.FLEXIBLE && { interruptible: false }),
		...(minimumGpuMemoryGiB !== undefined && {
			minimumGpuMemoryGiB: Math.max(
				minimumGpuMemoryGiB,
				placement.minimumGpuMemoryGiB ?? minimumGpuMemoryGiB
			),
		}),
	};
}

export function templateCreateSandbox(
	input: TemplateSandboxInput
): CreateSandboxDto {
	const { manifest, runtime, resources } = input;
	const egressMbps = manifest.network.egressBandwidthMbps;
	return {
		name: input.name,
		mode: SandboxMode.STANDARD,
		user: DEFAULT_SANDBOX_OS_USER,
		voucherSigning: VoucherSigningMode.DELEGATED,
		snapshot: input.snapshotName,
		env: runtime.env,
		secretEnv: runtime.secretEnv,
		workload: templateSandboxWorkload(manifest.workload),
		cpu: resources.cpu,
		memory: resources.memoryGiB,
		disk: resources.diskGiB,
		gpu: resources.gpu,
		autoStopInterval: autoStopInterval(manifest.workload),
		volumes: input.volumes.map(({ volumeId, mountPath }) => ({
			volumeId,
			mountPath,
		})),
		placement: input.placement,
		...(egressMbps !== undefined && {
			egressBandwidthBps: egressMbps * BITS_PER_MEGABIT,
		}),
	};
}
