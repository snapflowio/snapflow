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

//go:build linux

package guestinit

import (
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/atomicfile"
	"github.com/snapflowio/microvm-go/internal/filemode"
)

const workloadLogLimitBytes = 16 << 20

type workloadLog struct {
	log *guest.MarkedLog
}

func attachWorkloadLog(cmd *exec.Cmd) *workloadLog {
	if err := os.MkdirAll(guest.WorkloadLogDirectory, filemode.SharedDirectory); err != nil {
		Log("workload log unavailable: create directory: %v", err)
		return nil
	}
	file, err := os.OpenFile(filepath.Join(guest.WorkloadLogDirectory, guest.LogOutputFile), os.O_CREATE|os.O_WRONLY|os.O_TRUNC|os.O_APPEND, filemode.SharedFile)
	if err != nil {
		Log("workload log unavailable: open file: %v", err)
		return nil
	}
	output := &workloadLog{log: guest.NewMarkedLog(file, workloadLogLimitBytes)}
	cmd.Stdout = io.MultiWriter(os.Stdout, output.log.Stream(guest.LogStdoutMarker))
	cmd.Stderr = io.MultiWriter(os.Stderr, output.log.Stream(guest.LogStderrMarker))
	cmd.WaitDelay = processTerminationTimeout
	return output
}

func (output *workloadLog) close() {
	if output == nil {
		return
	}
	if err := output.log.Close(); err != nil {
		Log("workload log incomplete; output went to the console only: %v", err)
	}
	if output.log.Truncated() {
		Log("workload log reached %d bytes; later output went to the console only", workloadLogLimitBytes)
	}
}

func (output *workloadLog) finish(exitCode int) {
	if output == nil {
		return
	}
	output.close()
	if err := atomicfile.Replace(filepath.Join(guest.WorkloadLogDirectory, guest.LogExitCodeFile), []byte(strconv.Itoa(exitCode)), filemode.SharedFile); err != nil {
		Log("record workload exit code: %v", err)
	}
}
