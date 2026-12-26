/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { AccountClosureEvents } from '../../account-closure/constants/account-closure.constants';
import type { AccountDeletedNoticeEvent } from '../../account-closure/events/account-deleted-notice.event';
import type { AccountDeletionScheduledNoticeEvent } from '../../account-closure/events/account-deletion-scheduled-notice.event';
import type { ContractTerminationEvents } from '../../legal/constants/contract-termination.constants';
import type { LegalAcceptanceEvents } from '../../legal/constants/legal-acceptance.constants';
import type { LegalChangeNoticeEvents } from '../../legal/constants/legal-change-notice.constants';
import type { ContractTerminationAcknowledgeEvent } from '../../legal/events/contract-termination-acknowledge.event';
import type { ContractTerminationConfirmLinkEvent } from '../../legal/events/contract-termination-confirm-link.event';
import type { ImmediatePerformanceConfirmationEvent } from '../../legal/events/immediate-performance-confirmation.event';
import type { LegalChangeNoticeEvent } from '../../legal/events/legal-change-notice.event';
import type { MachineEvents } from '../../machine/constants/machine-events.constants';
import type { MachineDto } from '../../machine/dto/machine.dto';
import type { MachineState } from '../../machine/enums/machine-state.enum';
import type { MachineErasedUnconfirmedEvent } from '../../machine/events/machine-erased-unconfirmed.event';
import type { QuotaTierEvents } from '../../organization/constants/organization-quota-tier.constants';
import type { AutoTopUpEvents } from '../../settlement/constants/auto-top-up.constants';
import type { AutoTopUpConsentConfirmationEvent } from '../../settlement/events/auto-top-up-consent-confirmation.event';
import type { SupportAccessEvents } from '../../support-access/constants/support-access.constants';
import type { SupportAccessSessionStartedEvent } from '../../support-access/events/support-access-session-started.event';
import type { UserAccessNoticeEvents } from '../../user/constants/user-access.constants';
import type { UserAccessNoticeEvent } from '../../user/events/user-access-notice.event';
import type { VolumeEvents } from '../../volume/constants/volume-events.constants';
import type { VolumeDto } from '../../volume/dto/volume.dto';
import type { VolumeState } from '../../volume/enums/volume-state.enum';
import type {
	AbuseNoticeEvents,
	HostNoticeEvents,
	NoticedMachineState,
	SandboxNoticeEvents,
} from '../constants/notice.constants';
import type { AbuseDestructionEvidenceEvent } from '../events/abuse-destruction-evidence.event';
import type { CounterNoticeForwardEvent } from '../events/counter-notice-forward.event';
import type { RealtimeBroadcastOutboxPayload } from './realtime-broadcast.types';

interface QuotaTierEvaluationOutboxPayload {
	topic: typeof QuotaTierEvents.EVALUATE;
	organizationId: string;
}

export interface MachineNoticeCheckOutboxPayload {
	topic: typeof HostNoticeEvents.MACHINE_CHECK;
	organizationId: string;
	machineId: string;
	state: NoticedMachineState;
}

interface SandboxMachineUnavailableCheckOutboxPayload {
	topic: typeof SandboxNoticeEvents.MACHINE_UNAVAILABLE_CHECK;
	organizationId: string;
	machineId: string;
	unavailableSince: string;
}

export type CounterNoticeForwardOutboxPayload = {
	topic: typeof AbuseNoticeEvents.FORWARD_COUNTER_NOTICE;
} & CounterNoticeForwardEvent;

export type AbuseDestructionEvidenceOutboxPayload = {
	topic: typeof AbuseNoticeEvents.CAPTURE_DESTRUCTION_EVIDENCE;
} & AbuseDestructionEvidenceEvent;

type LegalChangeNoticeOutboxPayload = {
	topic: typeof LegalChangeNoticeEvents.NOTICE;
} & LegalChangeNoticeEvent;

type ContractTerminationConfirmLinkOutboxPayload = {
	topic: typeof ContractTerminationEvents.CONFIRM_LINK;
} & ContractTerminationConfirmLinkEvent;

type ContractTerminationAcknowledgeOutboxPayload = {
	topic: typeof ContractTerminationEvents.ACKNOWLEDGE;
} & ContractTerminationAcknowledgeEvent;

type ImmediatePerformanceConfirmationOutboxPayload = {
	topic: typeof LegalAcceptanceEvents.CONFIRM_IMMEDIATE_PERFORMANCE;
} & ImmediatePerformanceConfirmationEvent;

type AccountDeletedNoticeOutboxPayload = {
	topic: typeof AccountClosureEvents.DELETED_NOTICE;
} & AccountDeletedNoticeEvent;

type AccountDeletionScheduledNoticeOutboxPayload = {
	topic: typeof AccountClosureEvents.SCHEDULED_NOTICE;
} & AccountDeletionScheduledNoticeEvent;

type UserAccessNoticeOutboxPayload = {
	topic: typeof UserAccessNoticeEvents.NOTICE;
} & UserAccessNoticeEvent;

type SupportAccessSessionStartedOutboxPayload = {
	topic: typeof SupportAccessEvents.SESSION_STARTED;
} & SupportAccessSessionStartedEvent;

type AutoTopUpConsentConfirmationOutboxPayload = {
	topic: typeof AutoTopUpEvents.CONFIRM_CONSENT;
} & AutoTopUpConsentConfirmationEvent;

type MachineErasedUnconfirmedOutboxPayload = {
	topic: typeof MachineEvents.ERASED_UNCONFIRMED;
} & MachineErasedUnconfirmedEvent;

export type RealtimeOutboxPayload =
	| {
			topic: typeof MachineEvents.CREATED;
			machine: MachineDto;
	  }
	| {
			topic: typeof MachineEvents.STATE_UPDATED;
			machine: MachineDto;
			oldState: MachineState;
			newState: MachineState;
	  }
	| {
			topic: typeof MachineEvents.UNSCHEDULABLE_UPDATED;
			machine: MachineDto;
			oldUnschedulable: boolean;
			newUnschedulable: boolean;
	  }
	| {
			topic: typeof VolumeEvents.CREATED;
			volume: VolumeDto;
	  }
	| {
			topic: typeof VolumeEvents.STATE_UPDATED;
			volume: VolumeDto;
			oldState: VolumeState;
			newState: VolumeState;
	  }
	| {
			topic: typeof VolumeEvents.LAST_USED_AT_UPDATED;
			volume: VolumeDto;
	  }
	| RealtimeBroadcastOutboxPayload
	| MachineNoticeCheckOutboxPayload
	| SandboxMachineUnavailableCheckOutboxPayload
	| QuotaTierEvaluationOutboxPayload
	| CounterNoticeForwardOutboxPayload
	| AbuseDestructionEvidenceOutboxPayload
	| UserAccessNoticeOutboxPayload
	| LegalChangeNoticeOutboxPayload
	| ContractTerminationConfirmLinkOutboxPayload
	| ContractTerminationAcknowledgeOutboxPayload
	| ImmediatePerformanceConfirmationOutboxPayload
	| AccountDeletedNoticeOutboxPayload
	| AccountDeletionScheduledNoticeOutboxPayload
	| SupportAccessSessionStartedOutboxPayload
	| AutoTopUpConsentConfirmationOutboxPayload
	| MachineErasedUnconfirmedOutboxPayload;
