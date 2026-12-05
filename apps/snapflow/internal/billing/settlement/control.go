// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package settlement

import (
	"context"
	"errors"
	"fmt"

	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	settleOperation         = "settle machine channels"
	registerPayoutOperation = "register the machine's payout address"
	claimLimitReachedCode   = "claim_limit_reached"
	claimOnlyLimitedCode    = "claim_only_settlement_limited"
	claimsUnpaidCode        = "host_settlement_claims_unpaid"
)

var (
	errClaimLimitReached = errors.New("the escrow's hourly claim limit for this host is used up")
	errClaimsUnpaid      = errors.New("the escrow would pay nothing for these claims")
)

func settleChannels(
	ctx context.Context,
	client *control.Client,
	request apiclient.SettleMachineChannels,
) (*apiclient.HostSettlement, error) {
	response, err := client.SettleMachineChannelsWithResponse(ctx, request)
	settlement, err := apierror.Decode(settleOperation, response, err, (*apiclient.SettleMachineChannelsResult).GetJSON202)
	if err == nil {
		return settlement, nil
	}
	if apierror.HasCode(err, claimLimitReachedCode) || apierror.HasCode(err, claimOnlyLimitedCode) {
		return nil, fmt.Errorf("%w: %w", errClaimLimitReached, err)
	}
	if apierror.HasCode(err, claimsUnpaidCode) {
		return nil, fmt.Errorf("%w: %w", errClaimsUnpaid, err)
	}
	return nil, control.CheckRemoved(err)
}

func registerPayout(
	ctx context.Context,
	client *control.Client,
	request apiclient.RegisterPayoutAddress,
) (*apiclient.HostPayoutRegistration, error) {
	response, err := client.RegisterMachinePayoutAddressWithResponse(ctx, request)
	registration, err := apierror.Decode(
		registerPayoutOperation, response, err, (*apiclient.RegisterMachinePayoutAddressResult).GetJSON202,
	)
	if err != nil {
		return nil, control.CheckRemoved(err)
	}
	return registration, nil
}

func machineDraining(ctx context.Context, client *control.Client) (bool, error) {
	machine, err := client.AuthenticatedMachine(ctx)
	if err != nil {
		return false, err
	}
	return machine.Draining || machine.State == apiclient.MachineStateDraining, nil
}
