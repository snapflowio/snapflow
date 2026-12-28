/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { RequestContext } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import type { Response } from 'express';
import { errorMessage } from '../../../common/utils/error/error.util';
import { CONTROL_LONG_POLL_MAXIMUM_WAIT_SECONDS } from '../../../infra/control-wake/constants/control-wake.constants';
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
	MACHINE_DESIRED_STATE_REVOKED_DIGEST,
	MACHINE_DESIRED_STATE_WAKE_TOPIC,
} from '../../constants/machine-desired-state.constants';
import { MACHINE_HOST_SETTINGS_WAKE_TOPIC } from '../../constants/machine-host-settings.constants';
import type { MachineDesiredStateDto } from '../../dto/machine-desired-state.dto';
import { Machine } from '../../entities/machine.entity';
import type { MachineSession } from '../../entities/machine-session.entity';
import { MachineHostSettingsService } from '../host-settings/machine-host-settings.service';
import { MachineRevocationService } from '../machine-revocation.service';
import { MachineDesiredStateService } from './machine-desired-state.service';

const UNAVAILABLE_MESSAGE =
	'Machine desired-state polling is temporarily unavailable';

type Sections = Required<
	Omit<MachineDesiredStateDto, 'revision' | 'revocation'>
>;
type SectionKey = keyof Sections;
type BuiltSections = Partial<Sections>;
type SectionBuilders = { [Key in SectionKey]: () => Promise<Sections[Key]> };
type SectionDigests = Record<SectionKey, string>;

const SECTION_KEYS = [
	'workloads',
	'settlement',
	'tunnelPlan',
	'hostSettings',
] as const satisfies readonly SectionKey[];

const SECTION_WAKE_TOPICS: Record<SectionKey, string> = {
	workloads: MACHINE_DESIRED_STATE_WAKE_TOPIC,
	settlement: SETTLEMENT_WAKE_TOPIC,
	tunnelPlan: NETWORK_WAKE_TOPIC.MACHINE_TUNNEL_PLAN,
	hostSettings: MACHINE_HOST_SETTINGS_WAKE_TOPIC,
};

interface SectionWatch {
	machineId: string;
	builders: SectionBuilders;
	sections: BuiltSections;
	held: SectionDigests;
	signal: AbortSignal;
}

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
	private readonly settlementBuilds = new Map<
		string,
		Promise<Sections['settlement']>
	>();

	constructor(
		private readonly entityManager: EntityManager,
		private readonly wakes: ControlWakeService,
		private readonly desiredState: MachineDesiredStateService,
		private readonly settlement: MachineSettlementService,
		private readonly tunnelPlans: MachineTunnelPlanService,
		private readonly hostSettings: MachineHostSettingsService,
		private readonly revocations: MachineRevocationService
	) {}

	async send(response: Response, read: MachineDesiredStateRead): Promise<void> {
		if (this.wakes.isStopping()) {
			sendControlUnavailable(response, UNAVAILABLE_MESSAGE);
			return;
		}
		const builders = this.builders(read);
		const standing = await this.revocations.standing(read.machine.id);
		const held = heldDigests(read.ifNoneMatch, standing !== null);
		const waitMilliseconds = controlWaitMilliseconds(read.requestedWaitSeconds);
		const sections: BuiltSections = {};
		let revocation = standing;
		if (held && waitMilliseconds > 0) {
			const disconnected = await waitWhileConnected(response, (signal) =>
				this.firstChange({
					machineId: read.machine.id,
					builders,
					sections,
					held,
					signal: AbortSignal.any([
						signal,
						AbortSignal.timeout(waitMilliseconds),
					]),
				})
			);
			if (disconnected) return;
			if (this.wakes.isStopping()) {
				sendControlUnavailable(response, UNAVAILABLE_MESSAGE);
				return;
			}
			revocation = await this.revocations.standing(read.machine.id);
		} else {
			await this.buildSections(builders, sections);
		}
		const body = changedSections(sections, held);
		sendControlBody(
			response,
			revocation !== null
				? [body.revision, MACHINE_DESIRED_STATE_REVOKED_DIGEST].join(
						MACHINE_DESIRED_STATE_REVISION_SEPARATOR
					)
				: body.revision,
			read.ifNoneMatch,
			{ ...body, revocation }
		);
	}

	private async firstChange(watch: SectionWatch): Promise<void> {
		const settled = new AbortController();
		const signal = AbortSignal.any([watch.signal, settled.signal]);
		const failures = new Set<SectionKey>();
		try {
			await new Promise<void>((resolve, reject) => {
				signal.addEventListener('abort', () => resolve(), { once: true });
				for (const key of SECTION_KEYS) {
					this.watchSection(key, { ...watch, signal }, (failure) => {
						failures.add(key);
						if (failures.size === SECTION_KEYS.length) reject(failure);
					}).then(resolve, reject);
				}
			});
		} finally {
			settled.abort();
		}
	}

	private async watchSection(
		key: SectionKey,
		{ machineId, builders, sections, held, signal }: SectionWatch,
		onFailure: (failure: unknown) => void
	): Promise<void> {
		const topic = SECTION_WAKE_TOPICS[key];
		while (!signal.aborted && !this.wakes.isStopping()) {
			const version = this.wakes.capture(topic, machineId);
			try {
				await buildSection(sections, builders, key);
			} catch (error) {
				this.reportFailure(key, error);
				onFailure(error);
			}
			if (digestOf(sections, held, key) !== held[key]) return;
			await this.wakes.waitForChange(
				topic,
				machineId,
				version,
				CONTROL_LONG_POLL_MAXIMUM_WAIT_SECONDS * MILLISECONDS_PER_SECOND,
				signal
			);
		}
	}

	private async buildSections(
		builders: SectionBuilders,
		sections: BuiltSections
	): Promise<void> {
		const results = await Promise.allSettled(
			SECTION_KEYS.map((key) => buildSection(sections, builders, key))
		);
		const failures = results.flatMap((result, index) =>
			result.status === 'rejected'
				? [{ key: SECTION_KEYS[index], reason: result.reason }]
				: []
		);
		if (failures.length === SECTION_KEYS.length) throw failures[0].reason;
		for (const { key, reason } of failures) this.reportFailure(key, reason);
	}

	private reportFailure(key: SectionKey, failure: unknown): void {
		this.logger.warn(
			`Could not build the machine desired-state section ${key}: ${errorMessage(failure)}`
		);
	}

	private builders(read: MachineDesiredStateRead): SectionBuilders {
		return {
			workloads: () =>
				this.inFreshContext(() =>
					this.desiredState.build(read.machine.id, read.session)
				),
			settlement: () => this.settlementDocument(read.machine),
			tunnelPlan: () =>
				this.inFreshContext(() =>
					this.tunnelPlans.build(read.machine.id, read.session)
				),
			hostSettings: () =>
				this.inFreshContext(() =>
					this.hostSettings.document(read.session, read.clientIp)
				),
		};
	}

	private inFreshContext<Result>(
		build: () => Promise<Result>
	): Promise<Result> {
		return RequestContext.create(this.entityManager, build);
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

	private settlementDocument(
		machine: Machine
	): Promise<Sections['settlement']> {
		const key = `${machine.id}:${this.wakes.capture(SETTLEMENT_WAKE_TOPIC, machine.id)}`;
		const running = this.settlementBuilds.get(key);
		if (running !== undefined) return running;
		const build = this.settlementMachine(machine)
			.then((current) => this.settlement.document(current))
			.finally(() => this.settlementBuilds.delete(key));
		this.settlementBuilds.set(key, build);
		return build;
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
	ifNoneMatch: string | undefined,
	revoked: boolean
): SectionDigests | undefined {
	const parts = entityTagValue(ifNoneMatch)?.split(
		MACHINE_DESIRED_STATE_REVISION_SEPARATOR
	);
	if (!parts) return undefined;
	const marked = parts.at(-1) === MACHINE_DESIRED_STATE_REVOKED_DIGEST;
	if (marked !== revoked) return undefined;
	const digests = marked ? parts.slice(0, -1) : parts;
	if (digests.length !== SECTION_KEYS.length) return undefined;
	const [workloads, settlement, tunnelPlan, hostSettings] = digests;
	return { workloads, settlement, tunnelPlan, hostSettings };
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
	return { revision: revision(sections, held), revocation: null, ...changed };
}

function copySection<Key extends SectionKey>(
	target: BuiltSections,
	source: BuiltSections,
	key: Key
): void {
	target[key] = source[key];
}
