// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package canary

import (
	"context"
	"errors"
	"fmt"
	"net/http"

	"github.com/snapflowio/common-go/pkg/guestspec"
	"github.com/snapflowio/common-go/pkg/toolboxapi"
	"github.com/snapflowio/snapflow/internal/workloads/vmruntime"
)

const maximumExecuteResponseBytes = 8 << 20

type Session struct {
	runtime    Runtime
	workloadID string
}

func (session *Session) WorkloadID() string { return session.workloadID }

func (session *Session) Execute(ctx context.Context, request toolboxapi.ExecuteRequest) (toolboxapi.ExecuteResponse, error) {
	target, err := session.runtime.GuestServiceTarget(ctx, session.workloadID, guestspec.ToolboxService)
	if err != nil {
		return toolboxapi.ExecuteResponse{}, fmt.Errorf("resolve the canary toolbox: %w", err)
	}
	var result toolboxapi.ExecuteResponse
	if err := vmruntime.CallGuestService(ctx, target, http.MethodPost, toolboxapi.ExecutePath, request, &result, maximumExecuteResponseBytes); err != nil {
		return toolboxapi.ExecuteResponse{}, fmt.Errorf("call the canary toolbox: %w", err)
	}
	if result.TimedOut {
		return toolboxapi.ExecuteResponse{}, errors.New("the canary toolbox command timed out")
	}
	if result.Truncated {
		return toolboxapi.ExecuteResponse{}, errors.New("the canary toolbox command wrote more output than the guest returns")
	}
	return result, nil
}
