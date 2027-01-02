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

package docker

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"sync"
	"syscall"
	"time"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	guestconfig "github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/init/cgroup"
	"github.com/snapflowio/microvm-go/internal/guest/init/components"
	"github.com/snapflowio/microvm-go/internal/guest/init/launcher"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"github.com/snapflowio/microvm-go/internal/guest/init/mounts"
	"github.com/snapflowio/microvm-go/internal/guest/init/network"
	"github.com/snapflowio/microvm-go/internal/guest/init/process"
)

const (
	dockerEngineName = "Docker engine"
	RuntimeRoot      = "/run/snapflow/docker"

	dockerEngineSocketRoot    = RuntimeRoot + "/engine"
	dockerRootfsPath          = RuntimeRoot + "/rootfs"
	dockerDiskPath            = RuntimeRoot + "/disk"
	dockerDataPath            = dockerDiskPath + "/data"
	dockerScratchPath         = RuntimeRoot + "/scratch"
	dockerUpperPath           = dockerScratchPath + "/" + mounts.OverlayUpperName
	dockerWorkPath            = dockerScratchPath + "/" + mounts.OverlayWorkName
	dockerRuntimeStatePath    = "/run"
	dockerSocketMode          = 0o666
	dockerEngineStallWindow   = time.Minute
	dockerEngineReadyInterval = 100 * time.Millisecond
	dockerEngineProbeTimeout  = 2 * time.Second
)

type Engine struct {
	process    *process.Supervisor
	relay      *components.Relay
	errors     chan error
	starting   chan struct{}
	cgroup     cgroup.Group
	requestEnd sync.Once
}

type startupOutput struct {
	console  io.Writer
	progress chan<- struct{}
}

func (output startupOutput) Write(content []byte) (int, error) {
	select {
	case output.progress <- struct{}{}:
	default:
	}
	return output.console.Write(content)
}

func StartEngine(platform guestconfig.Platform, cfg *guestconfig.Boot, resolver []byte, children *process.Reaper) (*Engine, error) {
	bundle, component, found := dockerComponent(cfg)
	if !found {
		return nil, nil
	}
	if err := prepareDockerRoot(platform, bundle.MountPath, resolver); err != nil {
		return nil, err
	}
	engine := &Engine{errors: make(chan error, 1), starting: make(chan struct{}, 1), cgroup: cgroup.DockerPath}
	if err := engine.prepareCgroup(); err != nil {
		return nil, err
	}
	listener, err := listenDockerSocket()
	if err != nil {
		return nil, err
	}
	engine.relay = components.NewRelay(guest.Service{Name: component.Name}, listener, dialDockerEngine, engine.errors)
	go engine.relay.Serve()
	launch := dockerEngineLaunch(platform, cfg.Hostname, bundle.MountPath, component)
	launch.Stdout = startupOutput{console: os.Stdout, progress: engine.starting}
	launch.Stderr = startupOutput{console: os.Stderr, progress: engine.starting}
	engine.process, err = process.StartSupervisor(process.Spec{
		Name: dockerEngineName,
		Launch: func() (*exec.Cmd, error) {
			command, err := launch.Start(children)
			launch.Stdout, launch.Stderr = os.Stdout, os.Stderr
			return command, err
		},
	}, children)
	if err != nil {
		return nil, errors.Join(err, engine.relay.Close())
	}
	return engine, nil
}

func dockerComponent(cfg *guestconfig.Boot) (guestconfig.PlatformBundle, guest.Manifest, bool) {
	for _, bundle := range cfg.PlatformBundles {
		for _, component := range bundle.Components {
			if component.Feature == guest.FeatureDocker {
				return bundle, component, true
			}
		}
	}
	return guestconfig.PlatformBundle{}, guest.Manifest{}, false
}

func prepareDockerRoot(platform guestconfig.Platform, image string, resolver []byte) error {
	for _, directory := range []string{dockerDiskPath, dockerScratchPath} {
		if err := os.MkdirAll(directory, fileio.PrivateDirectory); err != nil {
			return fmt.Errorf("create %s: %w", directory, err)
		}
	}
	if err := mounts.MountDisk(context.Background(), platform, mounts.DiskMount{
		Serial: guestconfig.DockerDiskSerial, Target: dockerDiskPath, Filesystem: mounts.Ext4Filesystem, Timeout: mounts.BlockDeviceWaitTimeout,
	}); err != nil {
		return fmt.Errorf("mount the Docker disk: %w", err)
	}
	if err := mounts.Mount(mounts.TmpfsFilesystem, dockerScratchPath, mounts.TmpfsFilesystem, 0, ""); err != nil {
		return fmt.Errorf("mount the scratch space of the Docker engine: %w", err)
	}
	for _, directory := range []string{dockerEngineSocketRoot, dockerRootfsPath, dockerDataPath, dockerUpperPath, dockerWorkPath} {
		if err := os.MkdirAll(directory, fileio.SharedDirectory); err != nil {
			return fmt.Errorf("create %s: %w", directory, err)
		}
	}
	options := fmt.Sprintf("lowerdir=%s,upperdir=%s,workdir=%s", image, dockerUpperPath, dockerWorkPath)
	if err := mounts.Mount("overlay", dockerRootfsPath, "overlay", 0, options); err != nil {
		return fmt.Errorf("mount the root filesystem of the Docker engine: %w", err)
	}
	if len(resolver) == 0 {
		return nil
	}
	root, err := os.OpenRoot(dockerRootfsPath)
	if err != nil {
		return fmt.Errorf("open the root filesystem of the Docker engine: %w", err)
	}
	if err := errors.Join(fileio.ReplaceIn(root, network.ResolverPath, resolver, fileio.SharedFile), root.Close()); err != nil {
		return fmt.Errorf("write the resolver of the Docker engine: %w", err)
	}
	return nil
}

func dockerEngineLaunch(platform guestconfig.Platform, hostname, mountPath string, component guest.Manifest) launcher.Launch {
	executable := component.GuestPath[len(mountPath):]
	return launcher.Launch{
		Spec: launcher.ContainerSpec{
			Name:     component.Name,
			Rootfs:   dockerRootfsPath,
			Hostname: hostname,
			Init:     true,
			Binds: []launcher.Bind{
				{Target: dockerRuntimeStatePath},
				{Source: dockerEngineSocketRoot, Target: guest.DockerEngineSocketDirectory},
				{Source: dockerDataPath, Target: guest.DockerEngineDataRoot},
			},
			Launch: launcher.ProcessLaunch{
				Args:     append([]string{executable}, component.Args...),
				Env:      process.BuildGuestEnv(component.Env),
				Workdir:  mounts.PathSeparator,
				User:     guestconfig.DefaultOSUser,
				Platform: platform,
				Security: launcher.Security{Capabilities: launcher.EveryCapability(), Privileged: true},
			},
		},
		Namespaces: launcher.NamespaceFlags,
		Cgroup:     cgroup.DockerEnginePath,
	}
}

func (engine *Engine) prepareCgroup() error {
	if err := engine.cgroup.Create(); err != nil {
		return err
	}
	if err := cgroup.Group(cgroup.DockerEnginePath).Create(); err != nil {
		return err
	}
	cgroup.EnableControllers(cgroup.DockerPath)
	return nil
}

func listenDockerSocket() (net.Listener, error) {
	listener, err := (&net.ListenConfig{}).Listen(context.Background(), components.ServiceSocketNetwork, SocketPath)
	if err != nil {
		return nil, fmt.Errorf("listen on the Docker socket: %w", err)
	}
	if err := os.Chmod(SocketPath, dockerSocketMode); err != nil {
		return nil, errors.Join(fmt.Errorf("set the mode of the Docker socket: %w", err), listener.Close())
	}
	return listener, nil
}

func dialDockerEngine(ctx context.Context) (net.Conn, error) {
	return (&net.Dialer{}).DialContext(ctx, components.ServiceSocketNetwork, filepath.Join(dockerEngineSocketRoot, filepath.Base(guest.DockerEngineSocketPath)))
}

func (engine *Engine) Errors() <-chan error {
	if engine == nil {
		return nil
	}
	return engine.errors
}

func (engine *Engine) Stop(ctx context.Context, grace time.Duration) {
	if engine == nil {
		return
	}
	stopContext, cancel := context.WithTimeout(ctx, grace)
	defer cancel()
	engine.requestEnd.Do(func() {
		command := engine.process.Halt()
		if command == nil {
			return
		}
		if err := command.Process.Signal(syscall.SIGTERM); err != nil && !errors.Is(err, os.ErrProcessDone) {
			logging.Log("terminate the %s: %v", dockerEngineName, err)
		}
	})
	select {
	case <-engine.process.Done:
	case <-stopContext.Done():
		logging.Log("the stop grace of %s expired; killing the %s", grace, dockerEngineName)
	}
	if err := engine.cgroup.Kill(); err != nil {
		logging.Log("kill the %s: %v", dockerEngineName, err)
		return
	}
	<-engine.process.Done
}

func (engine *Engine) Kill() error {
	if engine == nil {
		return nil
	}
	engine.process.Halt()
	return engine.cgroup.Kill()
}

func (engine *Engine) Close(ctx context.Context) {
	if engine == nil {
		return
	}
	engine.Stop(context.WithoutCancel(ctx), guest.DefaultWorkloadStopGrace)
	if err := engine.relay.Close(); err != nil {
		logging.Log("close the Docker socket: %v", err)
	}
}

func Failure(cause error) error {
	logging.Log("start the %s: %v", dockerEngineName, cause)
	return guest.NewFailure(guest.FailureDockerEngine, "the Docker engine could not be started", cause)
}

const SocketPath = RuntimeRoot + "/docker.sock"
