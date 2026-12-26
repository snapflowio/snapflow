// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
package vmruntime

import (
	"context"

	"github.com/snapflowio/microvm-go"
)

func (runtime *Runtime) Logs(ctx context.Context, id string, cursor microvm.LogCursor) (microvm.LogStream, error) {
	return runtime.engine.Instances().Logs(ctx, id, cursor)
}
