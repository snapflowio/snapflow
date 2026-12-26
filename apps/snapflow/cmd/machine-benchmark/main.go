// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

//go:build linux

package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"os/signal"
	"syscall"

	"github.com/snapflowio/snapflow/internal/workloads/jobs/benchmark/suite"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	runCommand    = "run"
	challengeFlag = "challenge"
	challengeHelp = "BenchmarkMachinePayload as JSON"
	gpuHelperFlag = "gpu-helper"
	gpuHelperHelp = "Path of the GPU helper"
	diskDirectory = "/var/tmp"
	exitFailure   = 1
	usage         = "usage: machine-benchmark run --challenge <BenchmarkMachinePayload JSON> [--gpu-helper <path>]"
)

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	err := run(ctx, os.Args[1:], os.Stdout)
	stop()
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(exitFailure)
	}
}

func run(ctx context.Context, arguments []string, output io.Writer) error {
	challenge, gpuHelper, err := parseArguments(arguments)
	if err != nil {
		return err
	}
	runContext, cancel := context.WithDeadline(ctx, challenge.ExpiresAt)
	defer cancel()
	plan, err := suite.DefaultPlan(challenge.Profile, diskDirectory, gpuHelper)
	if err != nil {
		return err
	}
	measurements, err := suite.Run(runContext, challenge, plan)
	if err != nil {
		return err
	}
	encoded, err := json.Marshal(measurements)
	if err != nil {
		return fmt.Errorf("encode the benchmark measurements: %w", err)
	}
	if _, err := output.Write(encoded); err != nil {
		return fmt.Errorf("write the benchmark measurements: %w", err)
	}
	return nil
}

func parseArguments(arguments []string) (*apiclient.BenchmarkMachinePayload, string, error) {
	if len(arguments) == 0 || arguments[0] != runCommand {
		return nil, "", errors.New(usage)
	}
	flags := flag.NewFlagSet(runCommand, flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	encoded := flags.String(challengeFlag, "", challengeHelp)
	gpuHelper := flags.String(gpuHelperFlag, suite.DefaultGPUHelper, gpuHelperHelp)
	if err := flags.Parse(arguments[1:]); err != nil || *encoded == "" {
		return nil, "", errors.Join(errors.New(usage), err)
	}
	challenge := &apiclient.BenchmarkMachinePayload{}
	if err := json.Unmarshal([]byte(*encoded), challenge); err != nil {
		return nil, "", fmt.Errorf("decode the benchmark challenge: %w", err)
	}
	if challenge.ExpiresAt.IsZero() {
		return nil, "", errors.New("the benchmark challenge has no expiry")
	}
	return challenge, *gpuHelper, nil
}
