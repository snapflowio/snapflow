// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package benchmark

import (
	"errors"
	"fmt"
	"math"
	"time"

	"github.com/snapflowio/snapflow/internal/workloads/jobs/benchmark/suite"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const maximumClockSkew = 30 * time.Second

type Job struct {
	ResourceID string
	Challenge  *apiclient.BenchmarkMachinePayload
}

func checkChallenge(job Job, machineID string, now time.Time) error {
	challenge := job.Challenge
	if job.ResourceID != machineID {
		return errors.New("the machine benchmark job is addressed to another machine")
	}
	if challenge.SuiteVersion != suite.SuiteVersion {
		return fmt.Errorf("machine benchmark suite version %d is not supported", challenge.SuiteVersion)
	}
	issuedAt, expiresAt := challenge.IssuedAt, challenge.ExpiresAt
	if !now.Before(expiresAt) || issuedAt.After(now.Add(maximumClockSkew)) || !issuedAt.Before(expiresAt) {
		return errors.New("the machine benchmark challenge is expired or has invalid time bounds")
	}
	if shape := challenge.Shape; max(shape.Cpu, shape.MemoryGib, shape.DiskGib, shape.Gpu) > math.MaxInt32 {
		return errors.New("the machine benchmark shape exceeds the sandbox resource range")
	}
	return nil
}
