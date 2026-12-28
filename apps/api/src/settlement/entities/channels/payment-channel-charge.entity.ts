/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { OptionalProps } from '@mikro-orm/core';
import {
	Check,
	Entity,
	Index,
	ManyToOne,
	PrimaryKey,
	Property,
	Unique,
} from '@mikro-orm/decorators/legacy';
import type { Address } from 'viem';
import { sqlValueList } from '../../../infra/database/utils/sql-value-list.util';
import { Machine } from '../../../machine/entities/machine.entity';
import { PlacementPrice } from '../../../marketplace/entities/placement-price.entity';
import { Organization } from '../../../organization/entities/organization.entity';
import { Volume } from '../../../volume/entities/volume.entity';
import { ChargeKind } from '../../enums/channels/charge-kind.enum';
import { PostingHeldReason } from '../../enums/channels/posting-held-reason.enum';
import {
	addressColumn,
	amountColumn,
	createdAtColumn,
	timestampColumn,
	updatedAtColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../utils/settlement-columns.util';
import { PaymentChannel } from './payment-channel.entity';

const SUPPLIED_KINDS = sqlValueList([ChargeKind.COMPUTE, ChargeKind.VOLUME]);

@Entity({ tableName: 'payment_channel_charge' })
@Unique({
	name: 'UQ_payment_channel_charge_placement_price',
	properties: ['placementPriceId'],
})
@Index({
	name: 'IDX_payment_channel_charge_volume',
	properties: ['volumeId', 'startedAt'],
})
@Index({
	name: 'IDX_payment_channel_charge_channel',
	properties: ['paymentChannelId', 'startedAt', 'id'],
})
@Index({
	name: 'IDX_payment_channel_charge_workload',
	properties: ['workloadId', 'createdAt'],
})
@Index({
	name: 'IDX_payment_channel_charge_postable',
	expression: `create index "IDX_payment_channel_charge_postable" on "payment_channel_charge" ("hostAddress", "startedAt", "id") where "hostAddress" is not null and "postedMicroUsd" < least("supplyCostMicroUsd", "collectedMicroUsd" - "supplyReleasedMicroUsd")`,
})
@Index({
	name: 'IDX_payment_channel_charge_unposted',
	expression: `create index "IDX_payment_channel_charge_unposted" on "payment_channel_charge" ("hostAddress", "startedAt", "id") where "postedMicroUsd" < least("supplyCostMicroUsd", greatest("priceMicroUsd", 0) - "writtenOffMicroUsd" - "supplyReleasedMicroUsd")`,
})
@Index({
	name: 'IDX_payment_channel_charge_host_unsettled',
	expression: `create index "IDX_payment_channel_charge_host_unsettled" on "payment_channel_charge" ("hostAddress") where "settledAt" is null`,
})
@Index({
	name: 'IDX_payment_channel_charge_host',
	properties: ['hostOrganizationId', 'startedAt'],
})
@Index({
	name: 'IDX_payment_channel_charge_uncovered',
	expression: `create index "IDX_payment_channel_charge_uncovered" on "payment_channel_charge" ("paymentChannelId", "startedAt", "id") where "collectedMicroUsd" + "writtenOffMicroUsd" < "priceMicroUsd"`,
})
@Index({
	name: 'IDX_payment_channel_charge_unsettled',
	expression: `create index "IDX_payment_channel_charge_unsettled" on "payment_channel_charge" ("paymentChannelId") where "settledAt" is null`,
})
@Check({
	name: 'CHK_payment_channel_charge_kind',
	expression: `"kind" in (${sqlValueList(ChargeKind)})`,
})
@Check({
	name: 'CHK_payment_channel_charge_source',
	expression: `case "kind" when '${ChargeKind.COMPUTE}' then "placementPriceId" is not null and "workloadId" is not null and "volumeId" is null when '${ChargeKind.VOLUME}' then "volumeId" is not null and "placementPriceId" is null and "workloadId" is null else num_nonnulls("placementPriceId", "workloadId", "volumeId") = 0 end`,
})
@Check({
	name: 'CHK_payment_channel_charge_host',
	expression: `case when "kind" in (${SUPPLIED_KINDS}) then num_nulls("machineId", "hostOrganizationId", "hostAddress") = 0 else num_nonnulls("machineId", "hostOrganizationId", "hostAddress") = 0 and "supplyCostMicroUsd" = 0 end`,
})
@Check({
	name: 'CHK_payment_channel_charge_amounts',
	expression: `"supplyCostMicroUsd" >= 0 and "collectedMicroUsd" >= 0 and "writtenOffMicroUsd" >= 0 and "postedMicroUsd" >= 0 and "collectedMicroUsd" + "writtenOffMicroUsd" <= greatest("priceMicroUsd", 0) and "postedMicroUsd" <= least("supplyCostMicroUsd", "collectedMicroUsd") and "supplyCostMicroUsd" <= greatest("priceMicroUsd", 0) and ("priceMicroUsd" >= 0 or "kind" = '${ChargeKind.PLATFORM_SERVICE}')`,
})
@Check({
	name: 'CHK_payment_channel_charge_refunds',
	expression: `"refundedMicroUsd" >= 0 and "refundedMicroUsd" <= "collectedMicroUsd" and "supplyReleasedMicroUsd" >= 0 and "reclaimedMicroUsd" >= 0 and "reclaimedMicroUsd" <= "postedMicroUsd"`,
})
@Check({
	name: 'CHK_payment_channel_charge_posting_held',
	expression: `"postingHeldReason" is null or "postingHeldReason" in (${sqlValueList(PostingHeldReason)})`,
})
export class PaymentChannelCharge {
	[OptionalProps]?: 'id' | 'createdAt' | 'updatedAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => PaymentChannel,
		mapToPk: true,
		joinColumn: 'paymentChannelId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_payment_channel_charge_channel',
	})
	paymentChannelId: string;

	@Property(varcharColumn('kind'))
	kind: ChargeKind;

	@ManyToOne({
		entity: () => PlacementPrice,
		mapToPk: true,
		joinColumn: 'placementPriceId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_payment_channel_charge_placement_price',
	})
	placementPriceId: string | null;

	@Property({ ...varcharColumn('workloadId'), nullable: true })
	workloadId: string | null;

	@ManyToOne({
		entity: () => Volume,
		mapToPk: true,
		joinColumn: 'volumeId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_payment_channel_charge_volume',
	})
	volumeId: string | null;

	@ManyToOne({
		entity: () => Machine,
		mapToPk: true,
		joinColumn: 'machineId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_payment_channel_charge_machine',
	})
	machineId: string | null;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'hostOrganizationId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_payment_channel_charge_host_organization',
	})
	hostOrganizationId: string | null;

	@Property({ ...addressColumn('hostAddress'), nullable: true })
	hostAddress: Address | null;

	@Property(amountColumn('priceMicroUsd'))
	priceMicroUsd: string;

	@Property(amountColumn('supplyCostMicroUsd'))
	supplyCostMicroUsd: string;

	@Property(amountColumn('collectedMicroUsd'))
	collectedMicroUsd: string;

	@Property(amountColumn('writtenOffMicroUsd'))
	writtenOffMicroUsd: string;

	@Property(amountColumn('postedMicroUsd'))
	postedMicroUsd: string;

	@Property(amountColumn('refundedMicroUsd'))
	refundedMicroUsd: string;

	@Property(amountColumn('supplyReleasedMicroUsd'))
	supplyReleasedMicroUsd: string;

	@Property(amountColumn('reclaimedMicroUsd'))
	reclaimedMicroUsd: string;

	@Property({ ...varcharColumn('postingHeldReason'), nullable: true })
	postingHeldReason: PostingHeldReason | null;

	@Property(timestampColumn('startedAt'))
	startedAt: Date;

	@Property({ ...timestampColumn('endedAt'), nullable: true })
	endedAt: Date | null;

	@Property({ ...timestampColumn('settledAt'), nullable: true })
	settledAt: Date | null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}
