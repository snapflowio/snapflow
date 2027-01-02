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

package access

import (
	"context"
	"errors"
	"fmt"
	"io"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/control/protocol"
)

func (a *Access) Exec(ctx context.Context, instanceID string, request microvm.ExecRequest, streams microvm.ExecStreams) (microvm.ExecResult, error) {
	return a.exec(ctx, instanceID, protocol.ExecRequest{ExecRequest: request}, streams)
}

func (a *Access) ExecToObject(ctx context.Context, instanceID string, request microvm.ExecToObjectRequest) (microvm.ObjectReceipt, error) {
	return a.objects.Upload(ctx, request.Target, func(ctx context.Context, sink io.Writer) error {
		command := protocol.ExecRequest{
			ExecRequest: request.Exec, StreamCipher: protocol.StreamCipher{Recipient: request.Target.Recipient}, Gzip: request.Gzip,
		}
		return a.execObject(ctx, instanceID, command, microvm.ExecStreams{Stdout: sink}, request.Log)
	})
}

func (a *Access) ExecFromObject(ctx context.Context, instanceID string, request microvm.ExecFromObjectRequest) error {
	if err := request.Source.Validate(); err != nil {
		return err
	}
	command := protocol.ExecRequest{
		ExecRequest: request.Exec, StreamCipher: protocol.StreamCipher{FileKey: request.Source.FileKey}, Gunzip: request.Gunzip,
	}
	output := microvm.NewRedactor(request.Log, request.Exec.Env)
	streams := microvm.ExecStreams{Stdin: a.download(request.Source), Stdout: output}
	return errors.Join(a.execObject(ctx, instanceID, command, streams, request.Log), output.Flush())
}

func (a *Access) ArchiveToObject(ctx context.Context, instanceID string, request microvm.ArchiveToObjectRequest) (microvm.ObjectReceipt, error) {
	instance, err := a.runningWorkload(instanceID, operationArchiveVolume)
	if err != nil {
		return microvm.ObjectReceipt{}, err
	}
	return a.objects.Upload(ctx, request.Target, func(ctx context.Context, sink io.Writer) error {
		volume := protocol.VolumeRequest{VolumeArchive: request.Volume, StreamCipher: protocol.StreamCipher{Recipient: request.Target.Recipient}}
		return streamFailure(operationArchiveVolume, instance.ArchiveVolume(ctx, volume, sink))
	})
}

func (a *Access) ExtractFromObject(ctx context.Context, instanceID string, request microvm.ExtractFromObjectRequest) error {
	if err := request.Source.Validate(); err != nil {
		return err
	}
	instance, err := a.runningWorkload(instanceID, operationExtractVolume)
	if err != nil {
		return err
	}
	volume := protocol.VolumeRequest{
		VolumeArchive: microvm.VolumeArchive{Path: request.Path, Quiesce: true},
		StreamCipher:  protocol.StreamCipher{FileKey: request.Source.FileKey},
	}
	return streamFailure(operationExtractVolume, instance.ExtractVolume(ctx, volume, a.download(request.Source)))
}

func (a *Access) download(source microvm.ObjectStreamSource) microvm.StreamSource {
	return func(ctx context.Context, sink io.Writer) error {
		return a.objects.Download(ctx, source, sink)
	}
}

func (a *Access) exec(ctx context.Context, instanceID string, request protocol.ExecRequest, streams microvm.ExecStreams) (microvm.ExecResult, error) {
	instance, err := a.runningWorkload(instanceID, operationExec)
	if err != nil {
		return microvm.ExecResult{}, err
	}
	result, err := instance.Exec(ctx, request, streams)
	if err != nil {
		return microvm.ExecResult{}, streamFailure(operationExec, err)
	}
	return result, nil
}

func (a *Access) execObject(ctx context.Context, instanceID string, request protocol.ExecRequest, streams microvm.ExecStreams, log io.Writer) error {
	tail := &outputTail{}
	stderr := microvm.NewRedactor(io.MultiWriter(tail, log), request.Env)
	streams.Stderr = stderr
	result, err := a.exec(ctx, instanceID, request, streams)
	if err := errors.Join(err, stderr.Flush()); err != nil {
		return err
	}
	return commandFailure(request.ExecRequest, result, tail.String())
}

func commandFailure(request microvm.ExecRequest, result microvm.ExecResult, stderr string) error {
	if result.TimedOut {
		return microvm.Errorf(microvm.CodeCommandTimedOut, operationExec, "the command did not finish within %s", request.Timeout)
	}
	if result.ExitCode == 0 {
		return nil
	}
	if stderr == "" {
		return microvm.Errorf(microvm.CodeCommandFailed, operationExec, "the command exited with code %d", result.ExitCode)
	}
	return microvm.Errorf(microvm.CodeCommandFailed, operationExec, "the command exited with code %d: %s", result.ExitCode, stderr)
}

func streamFailure(operation string, err error) error {
	if err == nil {
		return nil
	}
	var problem *guest.ControlProblem
	if _, coded := microvm.CodeOf(err); coded || !errors.As(err, &problem) {
		return fmt.Errorf("%s: %w", operation, err)
	}
	return microvm.Errorf(microvm.CodeCommandFailed, operation, "%w", err)
}
