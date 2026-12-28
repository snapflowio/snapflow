// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package update

import (
	"context"
	"net/http"

	"github.com/snapflowio/snapflow/internal/agent/localapi/contract"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	readGPUOperation    = "read the machine's GPUs through the Snapflow service"
	rentGPUOperation    = "change GPU renting through the Snapflow service"
	controlGPUOperation = "change the GPU through the Snapflow service"
)

func ReadGPU(ctx context.Context, runtimeRoot string) (apiclient.MachineGpu, error) {
	return callGPU(ctx, runtimeRoot, http.MethodGet, contract.GPURoute, readGPUOperation, nil)
}

func RentGPU(ctx context.Context, runtimeRoot string, rent apiclient.RentMachineGpu) (apiclient.MachineGpu, error) {
	return callGPU(ctx, runtimeRoot, http.MethodPut, contract.GPURoute, rentGPUOperation, rent)
}

func ControlGPUCard(ctx context.Context, runtimeRoot string, change apiclient.ControlGpuCard) (apiclient.MachineGpu, error) {
	return callGPU(ctx, runtimeRoot, http.MethodPut, contract.GPUCardRoute, controlGPUOperation, change)
}

func callGPU(ctx context.Context, runtimeRoot, method, route, operation string, input any) (apiclient.MachineGpu, error) {
	var current apiclient.MachineGpu
	request, cancel := context.WithTimeout(ctx, daemonRequestTimeout)
	defer cancel()
	err := newDaemonChannel(runtimeRoot).call(request, method, route, operation, input, &current)
	return current, err
}
