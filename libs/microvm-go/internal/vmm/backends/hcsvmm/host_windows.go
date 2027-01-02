// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

//go:build windows

package hcsvmm

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"os"

	"github.com/snapflowio/microvm-go/internal/jail/scopes"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/vmm/backends/hcs"
	"golang.org/x/sys/windows"
)

const hostFailureExitCode = 1

func Init() {
	if len(os.Args) == 0 || os.Args[0] != hostName {
		return
	}
	logger := slog.New(slog.NewTextHandler(os.Stderr, nil))
	if err := host(context.Background(), logger); err != nil {
		logger.Error("the microVM host stopped with an error", "error", err)
		os.Exit(hostFailureExitCode)
	}
	os.Exit(0)
}

func host(ctx context.Context, logger *slog.Logger) (returnErr error) {
	stopRequests, err := vmm.StopRequests()
	if err != nil {
		return err
	}
	var accepted request
	if err := json.NewDecoder(os.Stdin).Decode(&accepted); err != nil {
		return fmt.Errorf("read the microVM request: %w", err)
	}
	scope, err := scopes.JoinScope(accepted.ID)
	if err != nil {
		return answer(err)
	}
	defer func() { returnErr = errors.Join(returnErr, closeScope(scope)) }()
	output, err := os.OpenFile(accepted.ConsolePath, logFileFlags, logFileMode)
	if err != nil {
		return answer(fmt.Errorf("open the guest console log: %w", err))
	}
	defer func() { returnErr = errors.Join(returnErr, output.Close()) }()
	machine, err := hcs.Create(ctx, hcs.Config{
		KernelPath:      accepted.KernelPath,
		InitrdPath:      accepted.InitrdPath,
		KernelArgs:      accepted.KernelArgs,
		MemoryBytes:     accepted.MemoryBytes,
		Processors:      accepted.Processors,
		ProcessorWeight: accepted.Weight,
		Disks:           accepted.Disks,
		GPUs:            accepted.GPUs,

		DiskBytesPerSecond:      accepted.DiskBytesPerSecond,
		DiskOperationsPerSecond: accepted.DiskOperationsPerSecond,

		DiskDirectory:  accepted.DiskDirectory,
		AccessLockPath: accepted.AccessLock,
		Console:        output,
		Logger:         logger,
	})
	if err != nil {
		return answer(err)
	}
	defer func() { returnErr = errors.Join(returnErr, machine.Close(ctx)) }()
	serving, err := serve(ctx, machine, accepted, logger)
	if err != nil {
		return answer(err)
	}
	defer func() { returnErr = errors.Join(returnErr, serving.close(ctx)) }()
	go serving.stopOnRequest(ctx, stopRequests)
	if err := answer(machine.Start(ctx)); err != nil {
		return err
	}
	if accepted.Network != nil {
		linked, cancel := context.WithCancel(ctx)
		defer cancel()
		go accepted.Network.run(linked, machine, logger)
	}
	status, err := machine.Wait(ctx)
	if err != nil {
		return err
	}
	logger.Info("the microVM exited", "instance_id", accepted.ID, "exit", status.String(), "detail", status.Detail)
	if status.Type != hcs.ExitGraceful && !serving.stopRequested() {
		return fmt.Errorf("the microVM exited: %s", status)
	}
	return nil
}

func closeScope(scope windows.Handle) error {
	if err := windows.CloseHandle(scope); err != nil {
		return fmt.Errorf("close the microVM resource scope: %w", err)
	}
	return nil
}

func answer(failure error) error {
	var result response
	if failure != nil {
		result.Error = failure.Error()
	}
	if err := json.NewEncoder(os.Stdout).Encode(result); err != nil {
		return errors.Join(failure, fmt.Errorf("answer the microVM request: %w", err))
	}
	return failure
}
