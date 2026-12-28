// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package control

import (
	"context"

	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	readGPUOperation    = "read the machine's GPUs"
	rentGPUOperation    = "change GPU renting"
	controlGPUOperation = "change the GPU"
)

func (client *Client) GPU(ctx context.Context) (*apiclient.MachineGpu, error) {
	response, err := client.GetAuthenticatedMachineGpuWithResponse(ctx)
	return apierror.Decode(readGPUOperation, response, err, (*apiclient.GetAuthenticatedMachineGpuResult).GetJSON200)
}

func (client *Client) RentGPU(ctx context.Context, rent apiclient.RentMachineGpu) (*apiclient.MachineGpu, error) {
	response, err := client.RentAuthenticatedMachineGpuWithResponse(ctx, rent)
	return apierror.Decode(rentGPUOperation, response, err, (*apiclient.RentAuthenticatedMachineGpuResult).GetJSON200)
}

func (client *Client) ControlGPUCard(ctx context.Context, change apiclient.ControlGpuCard) (*apiclient.MachineGpu, error) {
	response, err := client.ControlAuthenticatedMachineGpuCardWithResponse(ctx, change)
	return apierror.Decode(controlGPUOperation, response, err, (*apiclient.ControlAuthenticatedMachineGpuCardResult).GetJSON200)
}
