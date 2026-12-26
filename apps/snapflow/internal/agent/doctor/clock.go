// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package doctor

import (
	"fmt"

	"github.com/snapflowio/snapflow/internal/network/control"
)

const (
	maximumClockError    = control.MaximumClockSkew
	clockToleranceFormat = "; the Snapflow API refuses a machine whose clock is more than %d seconds off"
)

func clockRemediation() string {
	return clockSetup + fmt.Sprintf(clockToleranceFormat, int(maximumClockError.Seconds()))
}
