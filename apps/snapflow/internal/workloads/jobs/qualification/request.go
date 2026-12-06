// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package qualification

import (
	"encoding/json"
	"fmt"
	"time"

	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	policyVersion          = 1
	expectedAudience       = "snapflow-control-plane"
	maximumDurationSeconds = 120
	maximumDiskSampleBytes = 8 * 1024 * 1024
	maximumCPUIterations   = 100_000
	maximumClockSkew       = 30 * time.Second
)

func requiredChecks() []apiclient.MachineQualificationCheck {
	return []apiclient.MachineQualificationCheck{
		apiclient.MachineQualificationCheckRuntimeHealth,
		apiclient.MachineQualificationCheckStorageIo,
		apiclient.MachineQualificationCheckCpuBoundedWork,
		apiclient.MachineQualificationCheckMachineIdentity,
		apiclient.MachineQualificationCheckCanaryMicrovm,
	}
}

type Challenge struct {
	Request    *apiclient.MachineQualificationRequest
	RawPayload json.RawMessage
}

func requestDigest(rawPayload json.RawMessage) (string, error) {
	var payload struct {
		QualifyMachine json.RawMessage `json:"qualifyMachine"`
	}
	if err := json.Unmarshal(rawPayload, &payload); err != nil {
		return "", fmt.Errorf("decode machine qualification request: %w", err)
	}
	return workload.CanonicalDigest(payload.QualifyMachine)
}
