// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package localapi

import (
	"context"
	"net/http"

	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

type machineGPUs interface {
	GPU(ctx context.Context) (*apiclient.MachineGpu, error)
	RentGPU(ctx context.Context, rent apiclient.RentMachineGpu) (*apiclient.MachineGpu, error)
	ControlGPUCard(ctx context.Context, change apiclient.ControlGpuCard) (*apiclient.MachineGpu, error)
}

func (handlers *handlers) readGPU(writer http.ResponseWriter, request *http.Request) {
	current, err := handlers.gpus.GPU(request.Context())
	handlers.writeGPU(writer, request, current, err)
}

func (handlers *handlers) rentGPU(writer http.ResponseWriter, request *http.Request) {
	var rent apiclient.RentMachineGpu
	if !handlers.decodeUpdate(writer, request, &rent) {
		return
	}
	current, err := handlers.gpus.RentGPU(request.Context(), rent)
	handlers.writeGPU(writer, request, current, err)
}

func (handlers *handlers) controlGPUCard(writer http.ResponseWriter, request *http.Request) {
	var change apiclient.ControlGpuCard
	if !handlers.decodeUpdate(writer, request, &change) {
		return
	}
	current, err := handlers.gpus.ControlGPUCard(request.Context(), change)
	handlers.writeGPU(writer, request, current, err)
}

func (handlers *handlers) writeGPU(writer http.ResponseWriter, request *http.Request, current *apiclient.MachineGpu, err error) {
	if err != nil {
		handlers.writeFailure(writer, request, err)
		return
	}
	handlers.writeJSON(writer, request, current)
}
