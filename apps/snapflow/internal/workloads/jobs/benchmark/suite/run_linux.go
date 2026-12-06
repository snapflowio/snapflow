// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

//go:build linux

package suite

import (
	"context"
	"encoding/hex"
	"errors"
	"fmt"
	"net/http"
	"runtime/debug"
	"time"

	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

type Plan struct {
	CPUThreads        int
	CPU               CPUTiming
	MemoryBytes       uint64
	MemoryTouchPasses int
	DiskDirectory     string
	DiskBytes         uint64
	DiskTiming        DiskTiming
	SpeedtestStreams  int
	SpeedtestDuration time.Duration
	HTTPClient        *http.Client
	GPU               GPUConfig
}

func Run(ctx context.Context, challenge *apiclient.BenchmarkMachinePayload, plan Plan) (*apiclient.BenchmarkMeasurements, error) {
	nonce, err := ChallengeNonce(challenge)
	if err != nil {
		return nil, err
	}
	cpu, err := MeasureCPU(ctx, nonce, plan.CPUThreads, plan.CPU.Proof)
	if err != nil {
		return nil, fmt.Errorf("measure CPU: %w", err)
	}
	single, multi, err := MeasureCPUScores(ctx, plan.CPUThreads, plan.CPU)
	if err != nil {
		return nil, fmt.Errorf("measure CPU: %w", err)
	}
	cpu.SingleThreadScore, cpu.MultiThreadScore = int(single), int(multi)
	memoryBytes, err := memoryBudget(plan.MemoryBytes)
	if err != nil {
		return nil, fmt.Errorf("measure memory: %w", err)
	}
	memory, err := MeasureMemory(ctx, nonce, memoryBytes, plan.MemoryTouchPasses)
	if err != nil {
		return nil, fmt.Errorf("measure memory: %w", err)
	}
	debug.FreeOSMemory()
	disk, err := MeasureDisk(ctx, nonce, plan.DiskDirectory, plan.DiskBytes, plan.DiskTiming)
	if err != nil {
		return nil, fmt.Errorf("measure disk: %w", err)
	}
	speedtests, err := measureRequestedNetwork(ctx, challenge, plan)
	if err != nil {
		return nil, fmt.Errorf("measure network: %w", err)
	}
	gpus, err := MeasureGPUs(ctx, nonce, plan.GPU)
	if err != nil {
		return nil, fmt.Errorf("measure GPUs: %w", err)
	}
	return &apiclient.BenchmarkMeasurements{
		Cpu: cpu, Memory: memory, Disk: disk, Speedtests: speedtests, Gpus: gpus,
	}, nil
}

func measureRequestedNetwork(ctx context.Context, challenge *apiclient.BenchmarkMachinePayload, plan Plan) ([]apiclient.SpeedtestReceipt, error) {
	if challenge.SpeedtestUrl == nil || challenge.SpeedtestToken == nil {
		return []apiclient.SpeedtestReceipt{}, nil
	}
	return MeasureNetwork(ctx, SpeedtestConfig{
		URL: *challenge.SpeedtestUrl, Token: *challenge.SpeedtestToken,
		Streams: plan.SpeedtestStreams, Duration: plan.SpeedtestDuration, Client: plan.HTTPClient,
	})
}

func ChallengeNonce(challenge *apiclient.BenchmarkMachinePayload) ([]byte, error) {
	if challenge.SuiteVersion != SuiteVersion {
		return nil, fmt.Errorf("benchmark suite version %d is not supported", challenge.SuiteVersion)
	}
	if err := checkProfile(challenge.Profile); err != nil {
		return nil, err
	}
	if !time.Now().Before(challenge.ExpiresAt) {
		return nil, errors.New("the benchmark challenge has expired")
	}
	nonce, err := hex.DecodeString(challenge.Nonce)
	if err != nil || len(nonce) != NonceBytes {
		return nil, errors.New("the benchmark challenge nonce must be 32 hex-encoded bytes")
	}
	return nonce, nil
}
