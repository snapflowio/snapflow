/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { EDGE_STATUS } from '../enums/edge-status.enum';
import { EXPOSURE_BACKEND_STATE } from '../enums/exposure-backend-state.enum';
import { EXPOSURE_DESIRED_STATE } from '../enums/exposure-desired-state.enum';
import { EXPOSURE_KIND } from '../enums/exposure-kind.enum';
import { EXPOSURE_OBSERVED_STATE } from '../enums/exposure-observed-state.enum';
import { EXPOSURE_VISIBILITY } from '../enums/exposure-visibility.enum';
import { MACHINE_EDGE_BINDING_DESIRED_STATE } from '../enums/machine-edge-binding-desired-state.enum';
import {
	NETWORK_PROTOCOL,
	NETWORK_PROTOCOLS,
} from '../enums/network-protocol.enum';
import { SYSTEM_EXPOSURE_SERVICE } from '../enums/system-exposure-service.enum';
import { TUNNEL_CARRIER } from '../enums/tunnel-carrier.enum';
import { EXPOSURE_TARGET_HOST } from './exposure.constants';
import { MACHINE_EDGE_BINDING_STATE } from './machine-tunnel.constants';

export const NETWORKING_DATABASE_CHECK = {
	edgeStatus: `"status" IN (${sqlValueList(EDGE_STATUS)})`,
	edgeProtocols: `cardinality("supportedProtocols") > 0 AND "supportedProtocols" <@ ARRAY[${sqlValueList(NETWORK_PROTOCOLS)}]::text[]`,
	exposureKind: `"kind" IN (${sqlValueList(EXPOSURE_KIND)})`,
	exposureProtocol: `"protocol" IN (${sqlValueList(NETWORK_PROTOCOLS)})`,
	publicPortProtocol: `"protocol" IN ('${NETWORK_PROTOCOL.TCP}', '${NETWORK_PROTOCOL.UDP}')`,
	exposureKindProtocol: `
		("kind" = '${EXPOSURE_KIND.HTTP}' AND "protocol" = '${NETWORK_PROTOCOL.HTTP}')
		OR ("kind" = '${EXPOSURE_KIND.TCP}' AND "protocol" = '${NETWORK_PROTOCOL.TCP}')
		OR ("kind" = '${EXPOSURE_KIND.UDP}' AND "protocol" = '${NETWORK_PROTOCOL.UDP}')
		OR "kind" = '${EXPOSURE_KIND.SYSTEM}'
	`,
	exposureVisibility: `
		("kind" IN ('${EXPOSURE_KIND.HTTP}', '${EXPOSURE_KIND.SYSTEM}') AND "visibility" IN (${sqlValueList(EXPOSURE_VISIBILITY)}))
		OR ("kind" IN ('${EXPOSURE_KIND.TCP}', '${EXPOSURE_KIND.UDP}') AND "visibility" IS NULL)
	`,
	exposureSystemService: `
		("kind" = '${EXPOSURE_KIND.SYSTEM}' AND "systemService" IN (${sqlValueList(SYSTEM_EXPOSURE_SERVICE)}))
		OR ("kind" <> '${EXPOSURE_KIND.SYSTEM}' AND "systemService" IS NULL)
	`,
	exposureTarget: `
		("kind" = '${EXPOSURE_KIND.SYSTEM}' AND "systemService" = '${SYSTEM_EXPOSURE_SERVICE.LOGS}' AND "targetHost" = '${EXPOSURE_TARGET_HOST.MACHINE_LOGS}' AND (("desiredState" = '${EXPOSURE_DESIRED_STATE.ACTIVE}' AND "targetReference" IS NOT NULL) OR ("desiredState" <> '${EXPOSURE_DESIRED_STATE.ACTIVE}' AND "targetReference" IS NULL)))
		OR ("kind" = '${EXPOSURE_KIND.SYSTEM}' AND "systemService" = '${SYSTEM_EXPOSURE_SERVICE.SSH}' AND "targetHost" = '${EXPOSURE_TARGET_HOST.MACHINE_SSH_GATEWAY}' AND "targetReference" IS NULL)
		OR (NOT ("kind" = '${EXPOSURE_KIND.SYSTEM}' AND "systemService" IN ('${SYSTEM_EXPOSURE_SERVICE.LOGS}', '${SYSTEM_EXPOSURE_SERVICE.SSH}')) AND "targetHost" = '${EXPOSURE_TARGET_HOST.RUNTIME}' AND "targetReference" IS NULL)
	`,
	exposureSystemLease: `
		("kind" = '${EXPOSURE_KIND.SYSTEM}' AND (("desiredState" = '${EXPOSURE_DESIRED_STATE.ACTIVE}' AND "systemRequestedUntil" IS NOT NULL) OR ("desiredState" <> '${EXPOSURE_DESIRED_STATE.ACTIVE}' AND "systemRequestedUntil" IS NULL)))
		OR ("kind" <> '${EXPOSURE_KIND.SYSTEM}' AND "systemRequestedUntil" IS NULL)
	`,
	exposureOwner: `
		("ownerKind" = '${WorkloadOwnerKind.SANDBOX}' AND "sandboxId" IS NOT NULL AND "serviceId" IS NULL AND "previewDeploymentId" IS NULL)
		OR ("ownerKind" = '${WorkloadOwnerKind.SERVICE}' AND "sandboxId" IS NULL AND "serviceId" IS NOT NULL AND "previewDeploymentId" IS NULL)
		OR ("ownerKind" = '${WorkloadOwnerKind.PREVIEW}' AND "sandboxId" IS NULL AND "serviceId" IS NULL AND "previewDeploymentId" IS NOT NULL)
		OR ("ownerKind" = '${WorkloadOwnerKind.SPOT_CHECK}' AND "sandboxId" IS NULL AND "serviceId" IS NULL AND "previewDeploymentId" IS NULL)
	`,
	exposureServiceRoute: `
		(("domainId" IS NULL AND "domainRoute" IS NULL)
			OR ("domainId" IS NOT NULL AND "domainRoute" IS NOT NULL AND "kind" = '${EXPOSURE_KIND.HTTP}' AND "ownerKind" IN ('${WorkloadOwnerKind.SERVICE}', '${WorkloadOwnerKind.PREVIEW}', '${WorkloadOwnerKind.SANDBOX}')))
		AND ("publicPortReservationId" IS NULL
			OR ("kind" IN ('${EXPOSURE_KIND.TCP}', '${EXPOSURE_KIND.UDP}') AND "ownerKind" = '${WorkloadOwnerKind.SERVICE}'))
	`,
	exposureDesiredState: `"desiredState" IN (${sqlValueList(EXPOSURE_DESIRED_STATE)})`,
	exposureObservedState: `"observedState" IN (${sqlValueList(EXPOSURE_OBSERVED_STATE)})`,
	bindingDesiredState: `"desiredState" IN (${sqlValueList(MACHINE_EDGE_BINDING_DESIRED_STATE)})`,
	bindingObservedState: `"observedState" IN (${sqlValueList(MACHINE_EDGE_BINDING_STATE)})`,
	bindingCarrier: `"observedCarrier" IS NULL OR "observedCarrier" IN (${sqlValueList(TUNNEL_CARRIER)})`,
	backendProtocol: `"protocol" IN (${sqlValueList(NETWORK_PROTOCOLS)})`,
	backendState: `"state" IN (${sqlValueList(EXPOSURE_BACKEND_STATE)})`,
	backendCutover: `"cutoverVerifiedAt" IS NULL OR ("cutoverStartedAt" IS NOT NULL AND "cutoverVerifiedAt" >= "cutoverStartedAt")`,
} as const;
