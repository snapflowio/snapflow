// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package benchmark

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/distribution/reference"
	"github.com/snapflowio/common-go/pkg/toolboxapi"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/workloads/jobs/canary"
	"github.com/snapflowio/snapflow/internal/workloads/reconcile"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	guestUser         = "root"
	challengeVariable = "BENCHMARK_CHALLENGE"
	toolCommand       = "machine-benchmark run --challenge \"$" + challengeVariable + "\""
	idleCommand       = "sleep"
	idleArgument      = "infinity"
)

type machineBusyError struct{}

func (machineBusyError) Error() string {
	return "the machine benchmark needs an idle machine, but workloads are running"
}

func (machineBusyError) ErrorCode() string { return workload.ErrorCodeMachineBusy }

type Runtime interface {
	canary.Runtime
	Inventory(context.Context) ([]microvm.Observation, error)
}

type Config struct {
	Runtime          Runtime
	LocalRuntimes    *reconcile.LocalRuntimes
	Converger        canary.Converger
	Identity         *state.Identity
	MachineInventory func(context.Context) (*apiclient.HostInventory, error)
	BenchmarkImage   string
}

func Run(ctx context.Context, cfg Config, job Job) (*apiclient.BenchmarkMachineResult, error) {
	if err := cfg.validate(); err != nil {
		return nil, err
	}
	if err := checkChallenge(job, cfg.Identity.MachineID, time.Now()); err != nil {
		return nil, err
	}
	challenge := job.Challenge
	if err := assertIdle(ctx, cfg.Runtime); err != nil {
		return nil, err
	}
	machineInventory, err := cfg.MachineInventory(ctx)
	if err != nil {
		return nil, fmt.Errorf("collect the host inventory: %w", err)
	}
	benchmarkContext, cancel := context.WithDeadline(ctx, challenge.ExpiresAt)
	defer cancel()
	measurements, err := measure(benchmarkContext, cfg, challenge)
	if err != nil {
		return nil, err
	}
	return sign(cfg.Identity, challenge, cfg.BenchmarkImage, measurements, machineInventory, time.Now())
}

func (cfg Config) validate() error {
	if err := cfg.Identity.Validate(); err != nil {
		return fmt.Errorf("validate the machine benchmark identity: %w", err)
	}
	named, err := reference.ParseNormalizedNamed(cfg.BenchmarkImage)
	if err != nil {
		return fmt.Errorf("the guest release benchmark image is invalid: %w", err)
	}
	if _, pinned := named.(reference.Digested); !pinned {
		return errors.New("the guest release benchmark image must be pinned by digest")
	}
	return nil
}

func assertIdle(ctx context.Context, vmRuntime Runtime) error {
	observations, err := vmRuntime.Inventory(ctx)
	if err != nil {
		return fmt.Errorf("inspect running workloads: %w", err)
	}
	for _, observation := range observations {
		if observation.Info.State == microvm.StateStarted {
			return machineBusyError{}
		}
	}
	return nil
}

func measure(ctx context.Context, cfg Config, challenge *apiclient.BenchmarkMachinePayload) (*apiclient.BenchmarkMeasurements, error) {
	encoded, err := json.Marshal(challenge)
	if err != nil {
		return nil, fmt.Errorf("encode the machine benchmark challenge: %w", err)
	}
	measurements := &apiclient.BenchmarkMeasurements{}
	err = canary.Run(ctx, canary.Config{
		Runtime: cfg.Runtime, LocalRuntimes: cfg.LocalRuntimes, Converger: cfg.Converger,
	}, benchmarkSpec(challenge, cfg.BenchmarkImage), func(ctx context.Context, session *canary.Session) error {
		timeout := uint32(time.Until(challenge.ExpiresAt).Seconds())
		result, err := session.Execute(ctx, toolboxapi.ExecuteRequest{
			Command: toolCommand, Envs: map[string]string{challengeVariable: string(encoded)}, Timeout: &timeout,
		})
		if err != nil {
			return fmt.Errorf("run the machine benchmark tool: %w", err)
		}
		if result.ExitCode != 0 {
			return fmt.Errorf("the machine benchmark tool exited with %d: %s", result.ExitCode, result.Result)
		}
		if err := json.Unmarshal([]byte(result.Stdout), measurements); err != nil {
			return fmt.Errorf("decode the machine benchmark measurements: %w", err)
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return measurements, nil
}

func benchmarkSpec(challenge *apiclient.BenchmarkMachinePayload, image string) *apiclient.WorkloadSpec {
	shape := challenge.Shape
	usesGPU := shape.Gpu > 0
	pod := canary.Pod(image, guestUser, []string{idleCommand, idleArgument})
	for index := range pod.Containers {
		pod.Containers[index].Gpu = &usesGPU
	}
	return &apiclient.WorkloadSpec{
		Mode:         apiclient.WorkloadModeStandard,
		Capabilities: []apiclient.GuestCapability{workload.WorkloadCapabilityDirectIO},
		Resources: apiclient.WorkloadResources{
			CpuQuota: shape.Cpu, MemoryQuota: shape.MemoryGib, StorageQuota: shape.DiskGib, GpuQuota: shape.Gpu, ScreenGpu: &usesGPU,
		},
		Source:  canary.PodSource(),
		Pod:     pod,
		Restart: canary.NoRestart(),
	}
}
