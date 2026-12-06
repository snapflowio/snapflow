// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sandbox

import (
	"context"

	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

type SnapshotSource interface {
	Ensure(ctx context.Context, ref string) (release func(), err error)
}

type Snapshots interface {
	SnapshotSource
	Apply(revision int64, snapshots []apiclient.DesiredSnapshot)
}

func snapshotRef(spec *apiclient.SandboxSpec) string {
	switch {
	case spec.Image != nil:
		return spec.Image.Ref
	case spec.Backup != nil:
		return spec.Backup.Ref
	default:
		return ""
	}
}
