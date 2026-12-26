// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package reconcile

import (
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/snapflowio/snapflow/libs/api-client-go/apivalidation"
)

const (
	terminationSchema          = "WorkloadTermination"
	terminationMessageProperty = "message"
	terminationSignalProperty  = "signal"
)

type terminationLimits struct {
	message int
	signal  int
}

func loadTerminationLimits() (terminationLimits, error) {
	message, err := apivalidation.MaximumLength(terminationSchema, terminationMessageProperty)
	if err != nil {
		return terminationLimits{}, err
	}
	signal, err := apivalidation.MaximumLength(terminationSchema, terminationSignalProperty)
	if err != nil {
		return terminationLimits{}, err
	}
	return terminationLimits{message: message, signal: signal}, nil
}

func (limits terminationLimits) toAPI(termination guest.Termination) *apiclient.WorkloadTermination {
	converted := &apiclient.WorkloadTermination{
		Reason:              apiclient.WorkloadTerminationReason(termination.Reason),
		ExitCode:            termination.ExitCode,
		Message:             workload.BoundedReason(termination.Message, limits.message),
		At:                  termination.At,
		Restarts:            termination.Restarts,
		RestartLimitReached: termination.RestartLimitReached,
	}
	if signal := workload.BoundedReason(termination.Signal, limits.signal); signal != "" {
		converted.Signal = &signal
	}
	return converted
}
