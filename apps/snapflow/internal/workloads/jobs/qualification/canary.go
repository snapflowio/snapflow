// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package qualification

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"

	"github.com/snapflowio/common-go/pkg/toolboxapi"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/workloads/jobs/canary"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	canaryUser           = "root"
	canaryShell          = "sh"
	canaryShellCommand   = "-c"
	canaryCommandTimeout = 10
	canaryNameBytes      = 6
	canaryVariablePrefix = "K"
	canaryDigestPrefix   = "/tmp/."
	canaryEntrypoint     = "umask 077; printf %%s \"$%s\" | sha256sum | cut -d ' ' -f1 > %s; exec sleep 120"
	canaryCommand        = "while [ ! -s %[1]s ]; do sleep 0.1; done; cat %[1]s"
)

type canaryNames struct {
	variable   string
	digestPath string
}

func RunCanaryMicroVM(ctx context.Context, cfg Config, request *apiclient.MachineQualificationRequest) error {
	return runCanary(ctx, cfg, request, func(ctx context.Context, session *canary.Session, names canaryNames) error {
		return verifyCanarySecret(ctx, session, names, request.Nonce)
	})
}

func proveConfinement(ctx context.Context, cfg Config, request *apiclient.MachineQualificationRequest) error {
	verified, err := verifyRunningWorkloads(ctx, cfg.Runtime)
	if err != nil || verified {
		return err
	}
	return runCanary(ctx, cfg, request, func(ctx context.Context, session *canary.Session, _ canaryNames) error {
		return cfg.Runtime.VerifyConfinement(ctx, session.WorkloadID())
	})
}

func verifyRunningWorkloads(ctx context.Context, runtime Runtime) (bool, error) {
	observations, err := runtime.Inventory(ctx)
	if err != nil {
		return false, fmt.Errorf("list the running workloads: %w", err)
	}
	verified := false
	for _, observation := range observations {
		if observation.Info.State != microvm.StateStarted {
			continue
		}
		err := runtime.VerifyConfinement(ctx, observation.ID)
		if errors.Is(err, microvm.ErrInvalidState) || errors.Is(err, microvm.ErrNotFound) {
			continue
		}
		if err != nil {
			return false, fmt.Errorf("workload %s: %w", observation.ID, err)
		}
		verified = true
	}
	return verified, nil
}

func runCanary(
	ctx context.Context, cfg Config, request *apiclient.MachineQualificationRequest,
	verify func(context.Context, *canary.Session, canaryNames) error,
) error {
	names, err := newCanaryNames()
	if err != nil {
		return err
	}
	return canary.Run(ctx, canary.Config{
		Runtime: cfg.Runtime, LocalRuntimes: cfg.LocalRuntimes, Converger: cfg.Converger,
		Environment: map[string]string{names.variable: request.Nonce},
	}, canarySpec(request, names), func(ctx context.Context, session *canary.Session) error {
		return verify(ctx, session, names)
	})
}

func newCanaryNames() (canaryNames, error) {
	variable := make([]byte, canaryNameBytes)
	digestPath := make([]byte, canaryNameBytes)
	if _, err := rand.Read(variable); err != nil {
		return canaryNames{}, fmt.Errorf("generate machine qualification canary names: %w", err)
	}
	if _, err := rand.Read(digestPath); err != nil {
		return canaryNames{}, fmt.Errorf("generate machine qualification canary names: %w", err)
	}
	return canaryNames{
		variable:   canaryVariablePrefix + strings.ToUpper(hex.EncodeToString(variable)),
		digestPath: canaryDigestPrefix + hex.EncodeToString(digestPath),
	}, nil
}

func canarySpec(request *apiclient.MachineQualificationRequest, names canaryNames) *apiclient.WorkloadSpec {
	return &apiclient.WorkloadSpec{
		Mode:         apiclient.WorkloadModeEphemeral,
		Capabilities: []apiclient.GuestCapability{},
		Resources: apiclient.WorkloadResources{
			CpuQuota: request.Canary.Cpu, MemoryQuota: request.Canary.MemoryGiB, StorageQuota: request.Canary.StorageGiB,
		},
		Network: apiclient.NetworkPolicy{BlockAll: true},
		Source:  canary.PodSource(),
		Pod: canary.Pod(request.Canary.Snapshot, canaryUser, []string{
			canaryShell, canaryShellCommand, fmt.Sprintf(canaryEntrypoint, names.variable, names.digestPath),
		}),
		Restart: canary.NoRestart(),
	}
}

func verifyCanarySecret(ctx context.Context, session *canary.Session, names canaryNames, secret string) error {
	timeout := uint32(canaryCommandTimeout)
	result, err := session.Execute(ctx, toolboxapi.ExecuteRequest{
		Command: fmt.Sprintf(canaryCommand, names.digestPath), Timeout: &timeout,
	})
	if err != nil {
		return fmt.Errorf("execute machine qualification canary secret check: %w", err)
	}
	if result.ExitCode != 0 {
		return errors.New("machine qualification canary secret check failed")
	}
	expectedDigest := sha256.Sum256([]byte(secret))
	if strings.TrimSpace(result.Stdout) != hex.EncodeToString(expectedDigest[:]) {
		return errors.New("machine qualification canary secret digest did not match")
	}
	return nil
}
