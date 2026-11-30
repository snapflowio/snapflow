// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package settlement

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/snapflow/internal/network/control"
	apiclient "github.com/snapflowio/snapflow/libs/api-client-go"
)

const (
	settleOperation         = "settle machine channels"
	registerPayoutOperation = "register the machine's payout address"
	inspectDrainOperation   = "inspect whether the machine is draining"
	claimLimitReachedCode   = "claim_limit_reached"
)

var errClaimLimitReached = errors.New("the escrow's hourly claim limit for this host is used up")

type errorBody struct {
	Code string `json:"code"`
}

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
	if response != nil && errorCode(response.Body) == claimLimitReachedCode {
		return nil, fmt.Errorf("%w: %w", errClaimLimitReached, err)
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
	response, err := client.GetInfoForAuthenticatedMachineWithResponse(ctx)
	machine, err := apierror.Decode(
		inspectDrainOperation, response, err, (*apiclient.GetInfoForAuthenticatedMachineResult).GetJSON200,
	)
	if err != nil {
		return false, control.CheckRemoved(err)
	}
	return machine.Draining || machine.State == apiclient.MachineStateDraining, nil
}

func errorCode(body []byte) string {
	var failure errorBody
	if json.Unmarshal(body, &failure) != nil {
		return ""
	}
	return failure.Code
}
