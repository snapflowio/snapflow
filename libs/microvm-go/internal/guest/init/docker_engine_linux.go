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

package guestinit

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
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
)

const (
	dockerEngineName          = "Docker engine"
	dockerRuntimeRoot         = "/run/snapflow/docker"
	dockerSocketPath          = dockerRuntimeRoot + "/docker.sock"
	dockerEngineSocketRoot    = dockerRuntimeRoot + "/engine"
	dockerRootfsPath          = dockerRuntimeRoot + "/rootfs"
	dockerDiskPath            = dockerRuntimeRoot + "/disk"
	dockerDataPath            = dockerDiskPath + "/data"
	dockerScratchPath         = dockerRuntimeRoot + "/scratch"
	dockerUpperPath           = dockerScratchPath + "/" + overlayUpperName
	dockerWorkPath            = dockerScratchPath + "/" + overlayWorkName
	dockerRuntimeStatePath    = "/run"
	dockerSocketMode          = 0o666
	dockerEngineStallWindow   = time.Minute
	dockerEngineReadyInterval = 100 * time.Millisecond
	dockerEngineProbeTimeout  = 2 * time.Second
)

type dockerEngine struct {
	process    *processSupervisor
	relay      *platformServiceRelay
	errors     chan error
	starting   chan struct{}
	cgroup     cgroup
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

func startDockerEngine(platform guestconfig.Platform, cfg *guestconfig.Boot, resolver []byte, children *childReaper) (*dockerEngine, error) {
	bundle, component, found := dockerComponent(cfg)
	if !found {
		return nil, nil
	}
	if err := prepareDockerRoot(platform, bundle.MountPath, resolver); err != nil {
		return nil, err
	}
	engine := &dockerEngine{errors: make(chan error, 1), starting: make(chan struct{}, 1), cgroup: dockerCgroupPath}
	if err := engine.prepareCgroup(); err != nil {
		return nil, err
	}
	listener, err := listenDockerSocket()
	if err != nil {
		return nil, err
	}
	engine.relay = newPlatformServiceRelay(guest.Service{Name: component.Name}, listener, dialDockerEngine, engine.errors)
	go engine.relay.serve()
	launch := dockerEngineLaunch(platform, cfg.Hostname, bundle.MountPath, component)
	launch.stdout = startupOutput{console: os.Stdout, progress: engine.starting}
	launch.stderr = startupOutput{console: os.Stderr, progress: engine.starting}
	engine.process, err = startProcessSupervisor(processSpec{
		name: dockerEngineName,
		launch: func() (*exec.Cmd, error) {
			command, err := launch.start(children)
			launch.stdout, launch.stderr = os.Stdout, os.Stderr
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
	if err := mountDisk(context.Background(), platform, diskMount{
		serial: guestconfig.DockerDiskSerial, target: dockerDiskPath, filesystem: ext4Filesystem, timeout: blockDeviceWaitTimeout,
	}); err != nil {
		return fmt.Errorf("mount the Docker disk: %w", err)
	}
	if err := mount(tmpfsFilesystem, dockerScratchPath, tmpfsFilesystem, 0, ""); err != nil {
		return fmt.Errorf("mount the scratch space of the Docker engine: %w", err)
	}
	for _, directory := range []string{dockerEngineSocketRoot, dockerRootfsPath, dockerDataPath, dockerUpperPath, dockerWorkPath} {
		if err := os.MkdirAll(directory, fileio.SharedDirectory); err != nil {
			return fmt.Errorf("create %s: %w", directory, err)
		}
	}
	options := fmt.Sprintf("lowerdir=%s,upperdir=%s,workdir=%s", image, dockerUpperPath, dockerWorkPath)
	if err := mount("overlay", dockerRootfsPath, "overlay", 0, options); err != nil {
		return fmt.Errorf("mount the root filesystem of the Docker engine: %w", err)
	}
	if len(resolver) == 0 {
		return nil
	}
	root, err := os.OpenRoot(dockerRootfsPath)
	if err != nil {
		return fmt.Errorf("open the root filesystem of the Docker engine: %w", err)
	}
	if err := errors.Join(fileio.ReplaceIn(root, resolverPath, resolver, fileio.SharedFile), root.Close()); err != nil {
		return fmt.Errorf("write the resolver of the Docker engine: %w", err)
	}
	return nil
}

func dockerEngineLaunch(platform guestconfig.Platform, hostname, mountPath string, component guest.Manifest) containerLaunch {
	executable := component.GuestPath[len(mountPath):]
	return containerLaunch{
		spec: containerProcessSpec{
			Name:     component.Name,
			Rootfs:   dockerRootfsPath,
			Hostname: hostname,
			Init:     true,
			Binds: []containerBind{
				{Target: dockerRuntimeStatePath},
				{Source: dockerEngineSocketRoot, Target: guest.DockerEngineSocketDirectory},
				{Source: dockerDataPath, Target: guest.DockerEngineDataRoot},
			},
			Launch: processLaunch{
				Args:     append([]string{executable}, component.Args...),
				Env:      buildGuestEnv(component.Env),
				Workdir:  pathSeparator,
				User:     guestconfig.DefaultOSUser,
				Platform: platform,
				Security: processSecurity{Capabilities: everyCapability(), Privileged: true},
			},
		},
		namespaces: containerNamespaceFlags,
		cgroup:     dockerEngineCgroupPath,
	}
}

func (engine *dockerEngine) prepareCgroup() error {
	if err := engine.cgroup.create(); err != nil {
		return err
	}
	if err := cgroup(dockerEngineCgroupPath).create(); err != nil {
		return err
	}
	enableControllers(dockerCgroupPath)
	return nil
}

func listenDockerSocket() (net.Listener, error) {
	listener, err := (&net.ListenConfig{}).Listen(context.Background(), serviceSocketNetwork, dockerSocketPath)
	if err != nil {
		return nil, fmt.Errorf("listen on the Docker socket: %w", err)
	}
	if err := os.Chmod(dockerSocketPath, dockerSocketMode); err != nil {
		return nil, errors.Join(fmt.Errorf("set the mode of the Docker socket: %w", err), listener.Close())
	}
	return listener, nil
}

func dialDockerEngine(ctx context.Context) (net.Conn, error) {
	return (&net.Dialer{}).DialContext(ctx, serviceSocketNetwork, filepath.Join(dockerEngineSocketRoot, filepath.Base(guest.DockerEngineSocketPath)))
}

func (engine *dockerEngine) Errors() <-chan error {
	if engine == nil {
		return nil
	}
	return engine.errors
}

func (engine *dockerEngine) stop(ctx context.Context, grace time.Duration) {
	if engine == nil {
		return
	}
	stopContext, cancel := context.WithTimeout(ctx, grace)
	defer cancel()
	engine.requestEnd.Do(func() {
		command := engine.process.halt()
		if command == nil {
			return
		}
		if err := command.Process.Signal(syscall.SIGTERM); err != nil && !errors.Is(err, os.ErrProcessDone) {
			logging.Log("terminate the %s: %v", dockerEngineName, err)
		}
	})
	select {
	case <-engine.process.done:
	case <-stopContext.Done():
		logging.Log("the stop grace of %s expired; killing the %s", grace, dockerEngineName)
	}
	if err := engine.cgroup.kill(); err != nil {
		logging.Log("kill the %s: %v", dockerEngineName, err)
		return
	}
	<-engine.process.done
}

func (engine *dockerEngine) kill() error {
	if engine == nil {
		return nil
	}
	engine.process.halt()
	return engine.cgroup.kill()
}

func (engine *dockerEngine) close(ctx context.Context) {
	if engine == nil {
		return
	}
	engine.stop(context.WithoutCancel(ctx), guest.DefaultWorkloadStopGrace)
	if err := engine.relay.Close(); err != nil {
		logging.Log("close the Docker socket: %v", err)
	}
}

func dockerEngineFailure(cause error) error {
	logging.Log("start the %s: %v", dockerEngineName, cause)
	return guest.NewFailure(guest.FailureDockerEngine, "the Docker engine could not be started", cause)
}
