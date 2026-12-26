// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package vmruntime

import (
	"context"
	"errors"
	"io"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const runCommandOperation = "run command"

func (runtime *Runtime) RunCommand(
	ctx context.Context,
	assignment Assignment,
	command apiclient.WorkloadCommand,
	output io.Writer,
) (*apiclient.RunCommandResult, error) {
	if err := runtime.Adopt(ctx, assignment); err != nil {
		return nil, err
	}
	request := execRequest(command)
	stdout, stderr := microvm.NewRedactor(output, request.Env), microvm.NewRedactor(output, request.Env)
	result, err := runtime.engine.Instances().Exec(ctx, assignment.WorkloadID, request, microvm.ExecStreams{Stdout: stdout, Stderr: stderr})
	err = errors.Join(err, stdout.Flush(), stderr.Flush())
	switch {
	case err != nil:
		return nil, err
	case result.TimedOut:
		return nil, microvm.Errorf(microvm.CodeCommandTimedOut, runCommandOperation, "the command did not finish within %s", request.Timeout)
	case result.ExitCode != 0:
		return &apiclient.RunCommandResult{ExitCode: result.ExitCode},
			microvm.Errorf(microvm.CodeCommandFailed, runCommandOperation, "the command exited with code %d", result.ExitCode)
	}
	return &apiclient.RunCommandResult{}, nil
}

func (runtime *Runtime) ExecToObject(
	ctx context.Context,
	assignment Assignment,
	payload *apiclient.ExecToObjectPayload,
	partURL microvm.ObjectPartURL,
	log io.Writer,
) (*apiclient.JobObjectResult, error) {
	if err := runtime.Adopt(ctx, assignment); err != nil {
		return nil, err
	}
	return objectResult(runtime.engine.Instances().ExecToObject(ctx, assignment.WorkloadID, microvm.ExecToObjectRequest{
		Exec: execRequest(payload.Command), Gzip: payload.Gzip, Target: objectTarget(payload.Upload, partURL), Log: log,
	}))
}

func (runtime *Runtime) ExecFromObject(
	ctx context.Context,
	assignment Assignment,
	payload *apiclient.ExecFromObjectPayload,
	log io.Writer,
) error {
	if err := runtime.Adopt(ctx, assignment); err != nil {
		return err
	}
	return runtime.engine.Instances().ExecFromObject(ctx, assignment.WorkloadID, microvm.ExecFromObjectRequest{
		Exec: execRequest(payload.Command), Gunzip: payload.Gunzip, Source: objectSource(payload.Download), Log: log,
	})
}

func (runtime *Runtime) ArchiveToObject(
	ctx context.Context,
	assignment Assignment,
	payload *apiclient.ArchiveToObjectPayload,
	partURL microvm.ObjectPartURL,
) (*apiclient.JobObjectResult, error) {
	if err := runtime.Adopt(ctx, assignment); err != nil {
		return nil, err
	}
	return objectResult(runtime.engine.Instances().ArchiveToObject(ctx, assignment.WorkloadID, microvm.ArchiveToObjectRequest{
		Volume: microvm.VolumeArchive{Path: payload.Path, Quiesce: payload.Quiesce}, Target: objectTarget(payload.Upload, partURL),
	}))
}

func (runtime *Runtime) ExtractFromObject(ctx context.Context, assignment Assignment, payload *apiclient.ExtractFromObjectPayload) error {
	if err := runtime.Adopt(ctx, assignment); err != nil {
		return err
	}
	return runtime.engine.Instances().ExtractFromObject(ctx, assignment.WorkloadID, microvm.ExtractFromObjectRequest{
		Path: payload.Path, Source: objectSource(payload.Download),
	})
}

func execRequest(command apiclient.WorkloadCommand) microvm.ExecRequest {
	request := microvm.ExecRequest{
		Container: command.Container, Command: command.Command,
		Timeout: time.Duration(command.TimeoutSeconds) * time.Second,
	}
	if command.Env != nil {
		request.Env = *command.Env
	}
	if command.User != nil {
		request.User = *command.User
	}
	if command.Workdir != nil {
		request.Workdir = *command.Workdir
	}
	return request
}

func objectTarget(upload apiclient.JobObjectUpload, partURL microvm.ObjectPartURL) microvm.ObjectStreamTarget {
	target := microvm.ObjectStreamTarget{PartURL: partURL, PartBytes: upload.PartSizeBytes, MaximumBytes: upload.MaximumSizeBytes}
	if upload.Recipient != nil {
		target.Recipient = *upload.Recipient
	}
	return target
}

func objectSource(download apiclient.JobObjectDownload) microvm.ObjectStreamSource {
	source := microvm.ObjectStreamSource{URL: download.Url, SizeBytes: download.SizeBytes}
	if download.Sha256 != nil {
		source.SHA256 = *download.Sha256
	}
	if download.FileKey != nil {
		source.FileKey = *download.FileKey
	}
	return source
}

func objectResult(receipt microvm.ObjectReceipt, err error) (*apiclient.JobObjectResult, error) {
	if err != nil {
		return nil, err
	}
	result := &apiclient.JobObjectResult{SizeBytes: receipt.SizeBytes, Sha256: receipt.SHA256, Parts: make([]apiclient.JobObjectPart, 0, len(receipt.Parts))}
	for _, part := range receipt.Parts {
		result.Parts = append(result.Parts, apiclient.JobObjectPart{PartNumber: part.Number, Etag: part.ETag})
	}
	return result, nil
}
