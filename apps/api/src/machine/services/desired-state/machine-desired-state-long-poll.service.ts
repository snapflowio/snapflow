/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { errorMessage } from '../../../common/utils/error/error.util';
import { ControlWakeService } from '../../../infra/control-wake/services/control-wake.service';
import {
	controlWaitMilliseconds,
	entityTagValue,
	sendControlBody,
	sendControlUnavailable,
	waitWhileConnected,
} from '../../../infra/control-wake/utils/control-document-long-poll.util';
import { NETWORK_WAKE_TOPIC } from '../../../networking/constants/networking.constants';
import { MachineTunnelPlanService } from '../../../networking/services/machine-tunnel/machine-tunnel-plan.service';
import { SETTLEMENT_WAKE_TOPIC } from '../../../settlement/constants/payment-channel.constants';
import { MachineSettlementService } from '../../../settlement/services/machine-settlement.service';
import {
	MACHINE_DESIRED_STATE_PENDING_DIGEST,
	MACHINE_DESIRED_STATE_REVISION_SEPARATOR,
	MACHINE_DESIRED_STATE_WAKE_TOPIC,
} from '../../constants/machine-desired-state.constants';
import { MACHINE_HOST_SETTINGS_WAKE_TOPIC } from '../../constants/machine-host-settings.constants';
import type { MachineDesiredStateDto } from '../../dto/machine-desired-state.dto';
import { Machine } from '../../entities/machine.entity';
import type { MachineSession } from '../../entities/machine-session.entity';
import { MachineHostSettingsService } from '../host-settings/machine-host-settings.service';
import { MachineDesiredStateService } from './machine-desired-state.service';

const UNAVAILABLE_MESSAGE =
	'Machine desired-state polling is temporarily unavailable';

type Sections = Required<Omit<MachineDesiredStateDto, 'revision'>>;
type SectionKey = keyof Sections;
type BuiltSections = Partial<Sections>;
type SectionBuilders = { [Key in SectionKey]: () => Promise<Sections[Key]> };
type SectionDigests = Record<SectionKey, string>;
type WakeVersions = Record<SectionKey, number>;

const SECTION_KEYS = [
	'sandboxes',
	'settlement',
	'tunnelPlan',
	'hostSettings',
] as const satisfies readonly SectionKey[];

const SECTION_WAKE_TOPICS: Record<SectionKey, string> = {
	sandboxes: MACHINE_DESIRED_STATE_WAKE_TOPIC,
	settlement: SETTLEMENT_WAKE_TOPIC,
	tunnelPlan: NETWORK_WAKE_TOPIC.MACHINE_TUNNEL_PLAN,
	hostSettings: MACHINE_HOST_SETTINGS_WAKE_TOPIC,
};

export interface MachineDesiredStateRead {
	machine: Machine;
	session: MachineSession;
	clientIp: string | undefined;
	ifNoneMatch: string | undefined;
	requestedWaitSeconds: string | undefined;
}

@Injectable()
export class MachineDesiredStateLongPollService {
	private readonly logger = new Logger(MachineDesiredStateLongPollService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly wakes: ControlWakeService,
		private readonly desiredState: MachineDesiredStateService,
		private readonly settlement: MachineSettlementService,
		private readonly tunnelPlans: MachineTunnelPlanService,
		private readonly hostSettings: MachineHostSettingsService
	) {}

	async send(response: Response, read: MachineDesiredStateRead): Promise<void> {
		if (this.wakes.isStopping()) {
			sendControlUnavailable(response, UNAVAILABLE_MESSAGE);
			return;
		}
		const machineId = read.machine.id;
		const builders = this.builders(read);
		const versions = this.capture(machineId);
		const held = heldDigests(read.ifNoneMatch);
		let sections = await this.buildSections(builders, SECTION_KEYS, {});
		const waitMilliseconds = controlWaitMilliseconds(read.requestedWaitSeconds);
		if (held && unchanged(sections, held) && waitMilliseconds > 0) {
			const disconnected = await waitWhileConnected(response, (signal) =>
				this.waitForChange(machineId, versions, waitMilliseconds, signal)
			);
			if (disconnected) return;
			if (this.wakes.isStopping()) {
				sendControlUnavailable(response, UNAVAILABLE_MESSAGE);
				return;
			}
			const woken = SECTION_KEYS.filter(
				(key) =>
					this.wakes.capture(SECTION_WAKE_TOPICS[key], machineId) !==
					versions[key]
			);
			sections = await this.buildSections(
				builders,
				woken.length > 0 ? woken : SECTION_KEYS,
				sections
			);
		}
		sendControlBody(
			response,
			revision(sections, held),
			read.ifNoneMatch,
			changedSections(sections, held)
		);
	}

	private async buildSections(
		builders: SectionBuilders,
		keys: readonly SectionKey[],
		current: BuiltSections
	): Promise<BuiltSections> {
		const next: BuiltSections = { ...current };
		const results = await Promise.allSettled(
			keys.map((key) => buildSection(next, builders, key))
		);
		const failures = results.flatMap((result, index) =>
			result.status === 'rejected'
				? [{ key: keys[index], reason: result.reason }]
				: []
		);
		if (
			SECTION_KEYS.every((key) => next[key] === undefined) &&
			failures.length > 0
		) {
			throw failures[0].reason;
		}
		for (const failure of failures) {
			this.logger.warn(
				`Could not build the machine desired-state section ${failure.key}: ${errorMessage(failure.reason)}`
			);
		}
		return next;
	}

	private builders(read: MachineDesiredStateRead): SectionBuilders {
		return {
			sandboxes: () => this.desiredState.build(read.machine.id, read.session),
			settlement: async () =>
				this.settlement.document(await this.settlementMachine(read.machine)),
			tunnelPlan: () => this.tunnelPlans.build(read.machine.id, read.session),
			hostSettings: () =>
				this.hostSettings.document(read.machine.id, read.clientIp),
		};
	}

	private async settlementMachine(
		machine: Machine
	): Promise<Pick<Machine, 'id' | 'organizationId' | 'draining' | 'state'>> {
		return (
			(await this.entityManager
				.fork()
				.findOne(
					Machine,
					{ id: machine.id },
					{ fields: ['id', 'organizationId', 'draining', 'state'] }
				)) ?? machine
		);
	}

	private capture(machineId: string): WakeVersions {
		return {
			sandboxes: this.wakes.capture(SECTION_WAKE_TOPICS.sandboxes, machineId),
			settlement: this.wakes.capture(SECTION_WAKE_TOPICS.settlement, machineId),
			tunnelPlan: this.wakes.capture(SECTION_WAKE_TOPICS.tunnelPlan, machineId),
			hostSettings: this.wakes.capture(
				SECTION_WAKE_TOPICS.hostSettings,
				machineId
			),
		};
	}

	private async waitForChange(
		machineId: string,
		versions: WakeVersions,
		timeoutMilliseconds: number,
		disconnected: AbortSignal
	): Promise<void> {
		const settled = new AbortController();
		const signal = AbortSignal.any([settled.signal, disconnected]);
		await Promise.race(
			SECTION_KEYS.map((key) =>
				this.wakes.waitForChange(
					SECTION_WAKE_TOPICS[key],
					machineId,
					versions[key],
					timeoutMilliseconds,
					signal
				)
			)
		);
		settled.abort();
	}
}

async function buildSection<Key extends SectionKey>(
	target: BuiltSections,
	builders: SectionBuilders,
	key: Key
): Promise<void> {
	target[key] = await builders[key]();
}

function heldDigests(
	ifNoneMatch: string | undefined
): SectionDigests | undefined {
	const parts = entityTagValue(ifNoneMatch)?.split(
		MACHINE_DESIRED_STATE_REVISION_SEPARATOR
	);
	if (parts?.length !== SECTION_KEYS.length) return undefined;
	const [sandboxes, settlement, tunnelPlan, hostSettings] = parts;
	return { sandboxes, settlement, tunnelPlan, hostSettings };
}

function unchanged(sections: BuiltSections, held: SectionDigests): boolean {
	return SECTION_KEYS.every(
		(key) => digestOf(sections, held, key) === held[key]
	);
}

function digestOf(
	sections: BuiltSections,
	held: SectionDigests | undefined,
	key: SectionKey
): string {
	return (
		sections[key]?.digest ?? held?.[key] ?? MACHINE_DESIRED_STATE_PENDING_DIGEST
	);
}

function revision(
	sections: BuiltSections,
	held: SectionDigests | undefined
): string {
	return SECTION_KEYS.map((key) => digestOf(sections, held, key)).join(
		MACHINE_DESIRED_STATE_REVISION_SEPARATOR
	);
}

function changedSections(
	sections: BuiltSections,
	held: SectionDigests | undefined
): MachineDesiredStateDto {
	const changed: BuiltSections = {};
	for (const key of SECTION_KEYS) {
		const section = sections[key];
		if (section !== undefined && held?.[key] !== section.digest) {
			copySection(changed, sections, key);
		}
	}
	return { revision: revision(sections, held), ...changed };
}

function copySection<Key extends SectionKey>(
	target: BuiltSections,
	source: BuiltSections,
	key: Key
): void {
	target[key] = source[key];
}
