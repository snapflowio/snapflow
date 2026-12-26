// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package cli

import (
	"errors"

	"github.com/snapflowio/common-go/pkg/elevation"
	"github.com/snapflowio/snapflow/internal/ui/cli/text"
)

func RequireRoot(command string) error {
	if elevation.Active() {
		return nil
	}
	return Fail(ExitPermissionDenied, errors.New(text.NeedsRoot(command)), text.ElevationHint(command))
}
