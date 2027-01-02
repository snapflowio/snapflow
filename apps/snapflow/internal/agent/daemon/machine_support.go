// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package daemon

import (
	"fmt"
	"strings"

	"github.com/snapflowio/microvm-go/preflight"
)

const (
	preflightWarningSeparator = "; "
	requirementFormat         = "%s: %s"
)

func requireMachineSupport(report preflight.Report) error {
	unmet := preflight.UnmetRequired(report.Requirements)
	if len(unmet) == 0 {
		return nil
	}
	descriptions := make([]string, 0, len(unmet))
	for _, requirement := range unmet {
		descriptions = append(descriptions, fmt.Sprintf(requirementFormat, requirement.Check, requirement.Detail))
	}
	return fmt.Errorf("this machine does not meet the requirements to run workloads: %s", strings.Join(descriptions, preflightWarningSeparator))
}
