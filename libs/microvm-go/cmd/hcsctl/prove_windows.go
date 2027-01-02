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

package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/fs/ext4"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/fs/fsmaintenance"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/jail"
	"github.com/snapflowio/microvm-go/internal/vm"
	"github.com/snapflowio/microvm-go/internal/vm/vmspec"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/vmm/backends/hcsvmm"
	"github.com/snapflowio/microvm-go/preflight"
	"golang.org/x/sys/windows"
)

const (
	workspacePattern = "hcsctl-"
	proofDiskBytes   = 512 * bytesPerMiB
	rootDiskFile     = "root.raw"
	dataDiskFile     = "data.raw"
	buildExchange    = "build"
	checkExchange    = "check"
)

type proof struct {
	launcher *vm.Launcher
	backend  vmm.Backend
	paths    datadir.Layout
	logger   *slog.Logger
	timings  *timeline
	rootDisk string
	dataDisk string
}

type exchange struct {
	name    string
	disks   []vmm.Disk
	request fsmaintenance.Request
}

func prove(ctx context.Context, arguments []string) (returnErr error) {
	options, err := parseProveOptions(arguments)
	if err != nil {
		return err
	}
	if err := checkHost(); err != nil {
		return err
	}
	programData, err := windows.KnownFolderPath(windows.FOLDERID_ProgramData, windows.KF_FLAG_DEFAULT)
	if err != nil {
		return fmt.Errorf("locate the ProgramData folder: %w", err)
	}
	workspace, err := os.MkdirTemp(programData, workspacePattern)
	if err != nil {
		return fmt.Errorf("create the proof workspace: %w", err)
	}
	defer func() { returnErr = errors.Join(returnErr, os.RemoveAll(workspace)) }()
	proof, err := newProof(workspace, options)
	if err != nil {
		return err
	}
	defer func() { returnErr = errors.Join(returnErr, proof.timings.print(os.Stderr)) }()
	return proof.run(ctx)
}

func newProof(workspace string, options proveOptions) (*proof, error) {
	logger := slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelDebug}))
	paths := datadir.New(workspace)
	identities, err := jail.OpenIdentityRegistry(paths.SystemJailIdentitiesDir(), jail.SingleIdentity)
	if err != nil {
		return nil, err
	}
	backend := hcsvmm.NewBackend()
	return &proof{
		backend: backend, paths: paths, logger: logger, timings: newTimeline(),
		rootDisk: filepath.Join(workspace, rootDiskFile),
		dataDisk: filepath.Join(workspace, dataDiskFile),
		launcher: vm.NewLauncher(vm.Config{
			Paths: paths, KernelPath: options.kernel, InitrdPath: options.initrd,
			Backend: backend, Identities: identities, SerialConsole: true, Logger: logger,
		}),
	}, nil
}

func (p *proof) run(ctx context.Context) error {
	if err := ext4.Format(ctx, p.dataDisk, proofDiskBytes); err != nil {
		return err
	}
	if err := fileio.CreateSparse(p.rootDisk, proofDiskBytes, os.O_EXCL); err != nil {
		return fmt.Errorf("create the root disk: %w", err)
	}
	p.timings.mark("disks created")
	archive, output := io.Pipe()
	go func() { output.CloseWithError(writeProofArchive(output)) }()
	built, err := p.perform(ctx, exchange{
		name: buildExchange,
		disks: []vmm.Disk{
			{Path: p.rootDisk, Serial: fsmaintenance.TargetSerial, Private: true},
			{Path: p.dataDisk, Serial: fsmaintenance.ScratchSerial, Private: true},
		},
		request: fsmaintenance.Request{
			Operation: fsmaintenance.OperationBuildErofs,
			Header:    http.Header{fsmaintenance.FilesystemUUIDHeader: []string{uuid.NewString()}},
			Body:      archive,
		},
	})
	if err != nil {
		return errors.Join(err, archive.CloseWithError(err))
	}
	if built.ImageBytes < proofArchiveBytes || built.ImageBytes > proofDiskBytes {
		return fmt.Errorf("the guest built a root filesystem of %d bytes from %d bytes of random content", built.ImageBytes, proofArchiveBytes)
	}
	if err := report("the guest mounted the ext4 data disk and wrote a %d-byte root filesystem from a vsock stream", built.ImageBytes); err != nil {
		return err
	}
	if _, err := p.perform(ctx, exchange{
		name:    checkExchange,
		disks:   []vmm.Disk{{Path: p.dataDisk, Serial: fsmaintenance.TargetSerial, Private: true}},
		request: fsmaintenance.Request{Operation: fsmaintenance.OperationGrow},
	}); err != nil {
		return err
	}
	if err := report("a second guest checked the same data disk with e2fsck and resize2fs"); err != nil {
		return err
	}
	return proveNetworkProcess(ctx)
}

func proveNetworkProcess(ctx context.Context) error {
	if err := preflight.CheckNetworkPolicy(ctx); err != nil {
		return err
	}
	return report("the restricted network process started, answered and stopped")
}

func (p *proof) perform(ctx context.Context, exchange exchange) (_ fsmaintenance.Result, returnErr error) {
	instance := uuid.NewString()
	spec := vmspec.Spec{
		ID: instance, Kind: vmspec.KindFilesystemMaintainer,
		CPUQuota: vm.UtilityVCPUs, MemoryQuota: vm.UtilityMemoryGiB,
		ConfigDisk: p.paths.InstanceConfigDisk(instance), AdditionalDisks: exchange.disks,
	}
	spec.SocketPath, spec.VsockSocket = p.launcher.SocketPaths(spec.ID)
	if err := os.MkdirAll(p.paths.InstanceLogsDir(spec.ID), fileio.PrivateDirectory); err != nil {
		return fsmaintenance.Result{}, fmt.Errorf("create the log directory: %w", err)
	}
	boot := vm.UtilityBoot{InitMode: guestconfig.InitModeFilesystemMaintenance}
	if err := vm.WriteUtilityConfig(vm.UtilitySpec{Spec: spec, UtilityBoot: boot}); err != nil {
		return fsmaintenance.Result{}, err
	}
	defer func() { returnErr = errors.Join(returnErr, p.printLogs(exchange.name, instance)) }()
	process, err := p.launcher.StartUtility(ctx, spec)
	if err != nil {
		return fsmaintenance.Result{}, err
	}
	guest := p.launcher.VM(spec)
	defer func() { returnErr = errors.Join(returnErr, guest.Discard(context.WithoutCancel(ctx))) }()
	p.timings.mark(exchange.name + ": started")
	connection, err := guest.Dial(ctx, fsmaintenance.Port)
	if err != nil {
		return fsmaintenance.Result{}, err
	}
	p.timings.mark(exchange.name + ": guest answered on vsock")
	result, err := fsmaintenance.Run(ctx, p.logger, connection, exchange.request)
	if err != nil {
		return fsmaintenance.Result{}, err
	}
	p.timings.mark(exchange.name + ": disk operation finished")
	if err := p.backend.Monitor(spec.SocketPath).Shutdown(ctx); err != nil {
		return fsmaintenance.Result{}, err
	}
	p.timings.mark(exchange.name + ": stopped")
	return result, report("%s: host process %s", exchange.name, process.ExitDescription())
}

func (p *proof) printLogs(name, instance string) error {
	var failures []error
	for _, path := range []string{p.paths.InstanceAppLog(instance), p.paths.InstanceVMMLog(instance)} {
		content, err := os.ReadFile(path)
		if err != nil {
			failures = append(failures, fmt.Errorf("read the %s log: %w", name, err))
			continue
		}
		_, err = fmt.Fprintf(os.Stderr, "--- %s %s\n%s\n", name, filepath.Base(path), content)
		failures = append(failures, err)
	}
	return errors.Join(failures...)
}

func report(format string, values ...any) error {
	_, err := fmt.Fprintf(os.Stdout, "proved: "+format+"\n", values...)
	return err
}
