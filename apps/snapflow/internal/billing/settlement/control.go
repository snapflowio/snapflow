// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package settlement

import (
	"context"

	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const registerPayoutOperation = "register the machine's payout address"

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
