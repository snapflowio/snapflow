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
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strconv"
	"time"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/fileio"
)

const (
	workloadLogLimitBytes    = 16 << 20
	workloadOutputDrainDelay = 10 * time.Second
)

type workloadLog struct {
	log *guest.MarkedLog
}

func openWorkloadLog() *workloadLog {
	if err := os.MkdirAll(guest.WorkloadLogDirectory, fileio.SharedDirectory); err != nil {
		Log("workload log unavailable: create directory: %v", err)
		return nil
	}
	file, err := os.OpenFile(filepath.Join(guest.WorkloadLogDirectory, guest.LogOutputFile), os.O_CREATE|os.O_WRONLY|os.O_TRUNC|os.O_APPEND, fileio.SharedFile)
	if err != nil {
		Log("workload log unavailable: open file: %v", err)
		return nil
	}
	return &workloadLog{log: guest.NewMarkedLog(file, workloadLogLimitBytes)}
}

func (output *workloadLog) stdout(extra ...io.Writer) io.Writer {
	return output.stream(os.Stdout, guest.LogStdoutMarker, extra)
}

func (output *workloadLog) stderr(extra ...io.Writer) io.Writer {
	return output.stream(os.Stderr, guest.LogStderrMarker, extra)
}

func (output *workloadLog) stream(console io.Writer, marker string, extra []io.Writer) io.Writer {
	writers := append([]io.Writer{console}, extra...)
	if output != nil {
		writers = append(writers, output.log.Stream(marker))
	}
	return io.MultiWriter(writers...)
}

func (output *workloadLog) annotate(format string, args ...any) {
	line := fmt.Sprintf(format, args...)
	Log("%s %s", guest.WorkloadHookLogPrefix, line)
	if output == nil {
		return
	}
	if _, err := fmt.Fprintf(output.log.Stream(guest.LogStdoutMarker), "%s %s\n", guest.WorkloadHookLogPrefix, line); err != nil {
		Log("write workload log annotation: %v", err)
	}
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
	if err := fileio.WriteAtomic(filepath.Join(guest.WorkloadLogDirectory, guest.LogExitCodeFile), []byte(strconv.Itoa(exitCode)), fileio.SharedFile); err != nil {
		Log("record workload exit code: %v", err)
	}
}
