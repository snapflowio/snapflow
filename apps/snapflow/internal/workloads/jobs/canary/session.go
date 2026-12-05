// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package canary

import (
	"context"
	"fmt"
	"net/http"

	"github.com/snapflowio/common-go/pkg/guestspec"
	"github.com/snapflowio/common-go/pkg/toolboxapi"
	"github.com/snapflowio/snapflow/internal/workloads/sandboxruntime"
)

type Session struct {
	runtime   Runtime
	sandboxID string
}

func (session *Session) Execute(ctx context.Context, request toolboxapi.ExecuteRequest) (toolboxapi.ExecuteResponse, error) {
	target, err := session.runtime.GuestServiceTarget(ctx, session.sandboxID, guestspec.ToolboxService)
	if err != nil {
		return toolboxapi.ExecuteResponse{}, fmt.Errorf("resolve the canary toolbox: %w", err)
	}
	var result toolboxapi.ExecuteResponse
	if err := sandboxruntime.CallGuestService(ctx, target, http.MethodPost, toolboxapi.ExecutePath, request, &result); err != nil {
		return toolboxapi.ExecuteResponse{}, fmt.Errorf("call the canary toolbox: %w", err)
	}
	return result, nil
}
