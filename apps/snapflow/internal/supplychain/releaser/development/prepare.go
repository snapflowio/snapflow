// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

//go:build linux

package development

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"time"

	"github.com/snapflowio/common-go/pkg/deployment"
	"github.com/snapflowio/common-go/pkg/diskspace"
	"github.com/snapflowio/common-go/pkg/elevation"
	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/supplychain/guestrelease"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
	"github.com/snapflowio/snapflow/internal/ui/cli/text"
	"golang.org/x/sys/unix"
)

const (
	registryHealthURL              = "http://registry:5000/v2/"
	registryTimeout                = 5 * time.Second
	kvmDevicePath                  = "/dev/kvm"
	minimumPreparationStorageBytes = 10 * 1024 * 1024 * 1024
	lifecyclePackage               = "./apps/snapflow/cmd/snapflow"
	erofsUtilsDockerfile           = "images/guest/erofs-utils/Dockerfile"
	mkfsErofsFileName              = "mkfs.erofs"
	guestKernelDockerfile          = "images/guest/kernel/Dockerfile"
	guestKernelFileName            = "kernel"
	guestKernelVersionFileName     = "kernel-version"
	guestKernelBuildJobsArgument   = "KERNEL_BUILD_JOBS"
	developmentKernelBuildJobs     = 4
	workRootPattern                = ".prepare-"
	developmentVersionPrefix       = "0.0.0-dev."
	guestKernelHypervisorArgument  = "KERNEL_HYPERVISOR"
	hyperVKernel                   = "hyperv"
	TargetLinux                    = "linux"
	TargetWindows                  = "windows"
	exportedBundleMode             = 0o644
	exportDirectoryMode            = 0o755
)

func requiredDevelopmentTools(target string) []string {
	if target == TargetWindows {
		return []string{buildctlCommand, "git", "go"}
	}
	return []string{buildctlCommand, "git", "go", "sudo"}
}

type Config struct {
	WorkspaceRoot    string
	ReleaseStateHome string
	Version          string
	TargetOS         string
	OutputDirectory  string
	GPUDriver        bool
	Stdout           io.Writer
	Stderr           io.Writer
	Stdin            io.Reader
}

type Result struct {
	Profile      deployment.Profile `json:"profile"`
	Version      string             `json:"version"`
	GuestRelease string             `json:"guestRelease"`
	BundleDigest string             `json:"bundleDigest,omitempty"`
	Bundle       string             `json:"bundle,omitempty"`
	NextCommands []string           `json:"nextCommands"`
}

func Prepare(ctx context.Context, cfg Config) (result Result, resultErr error) {
	paths, err := resolvePaths(cfg.WorkspaceRoot, cfg.ReleaseStateHome)
	if err != nil {
		return Result{}, err
	}
	target, err := resolveTarget(cfg)
	if err != nil {
		return Result{}, err
	}
	identity := newReleaseIdentity(cfg.Version)
	executor := commandExecutor{stdout: cfg.Stdout, stderr: cfg.Stderr, stdin: cfg.Stdin}
	if err := checkPrerequisites(ctx, executor, paths, target); err != nil {
		return Result{}, err
	}
	if identity.revision, err = executor.output(ctx, paths.workspace, "git", "rev-parse", "HEAD"); err != nil {
		return Result{}, err
	}
	workRoot, err := os.MkdirTemp(paths.state, workRootPattern)
	if err != nil {
		return Result{}, fmt.Errorf("create development release workspace: %w", err)
	}
	defer func() {
		if removeErr := os.RemoveAll(workRoot); removeErr != nil {
			resultErr = errors.Join(resultErr, fmt.Errorf("remove development release workspace: %w", removeErr))
		}
	}()
	built, err := buildRelease(ctx, executor, paths.workspace, workRoot, identity, target, cfg.GPUDriver)
	if err != nil {
		return Result{}, err
	}
	if target == TargetWindows {
		return exportRelease(identity, built, cfg.OutputDirectory)
	}
	return installRelease(ctx, executor, paths, identity, built)
}

func resolveTarget(cfg Config) (string, error) {
	target := strings.TrimSpace(cfg.TargetOS)
	switch target {
	case "", TargetLinux:
		return TargetLinux, nil
	case TargetWindows:
		if !filepath.IsAbs(strings.TrimSpace(cfg.OutputDirectory)) {
			return "", errors.New("a Windows development release needs an absolute output directory")
		}
		return TargetWindows, nil
	default:
		return "", fmt.Errorf("development Snapflow releases target linux or windows, not %s", target)
	}
}

func exportRelease(identity releaseIdentity, built builtRelease, outputDirectory string) (Result, error) {
	directory := filepath.Clean(strings.TrimSpace(outputDirectory))
	if err := os.MkdirAll(directory, exportDirectoryMode); err != nil {
		return Result{}, fmt.Errorf("create the release output directory: %w", err)
	}
	contents, err := os.ReadFile(built.bundle)
	if err != nil {
		return Result{}, fmt.Errorf("read the Windows development release: %w", err)
	}
	destination := filepath.Join(directory, filepath.Base(built.bundle))
	if err := os.WriteFile(destination, contents, exportedBundleMode); err != nil {
		return Result{}, fmt.Errorf("write the Windows development release: %w", err)
	}
	return Result{
		Profile: deployment.Development, Version: identity.version,
		GuestRelease: built.guestRelease, Bundle: destination,
		NextCommands: []string{text.DevelopmentWindowsInstall + filepath.Base(destination)},
	}, nil
}

type releaseIdentity struct {
	version  string
	revision string
	builtAt  time.Time
}

type builtRelease struct {
	bundle       string
	lifecycleCLI string
	guestRelease string
}

func newReleaseIdentity(version string) releaseIdentity {
	identity := releaseIdentity{version: strings.TrimSpace(version), builtAt: time.Now().UTC()}
	if identity.version == "" {
		identity.version = developmentVersionPrefix + strconv.FormatInt(identity.builtAt.UnixNano(), 10)
	}
	return identity
}

func checkPrerequisites(ctx context.Context, executor commandExecutor, paths releasePaths, target string) error {
	if err := validateDevelopmentHost(paths.state, target); err != nil {
		return err
	}
	if err := checkRegistry(ctx); err != nil {
		return err
	}
	if err := executor.buildctl(ctx, paths.workspace, "debug", "workers"); err != nil {
		return errors.New("development BuildKit is unavailable; rebuild the development container with its buildkit service")
	}
	return nil
}

func buildRelease(
	ctx context.Context,
	executor commandExecutor,
	workspace, workRoot string,
	identity releaseIdentity,
	target string,
	gpuDriver bool,
) (builtRelease, error) {
	if err := buildGuestImages(ctx, executor, workspace, identity.version, gpuDriver); err != nil {
		return builtRelease{}, err
	}
	mkfsErofs, err := buildErofsUtils(ctx, executor, workspace, filepath.Join(workRoot, "erofs-utils"))
	if err != nil {
		return builtRelease{}, err
	}
	guestRelease, err := guestrelease.Publish(ctx, guestrelease.PublishConfig{
		Repository: config.DevelopmentGuestRepository,
		Version:    identity.version, Revision: identity.revision, Platforms: "linux/" + runtime.GOARCH,
		Desktop: true, Docker: true, GPU: gpuDriver, Insecure: true, MkfsErofs: mkfsErofs,
	})
	if err != nil {
		return builtRelease{}, fmt.Errorf("publish development guest release: %w", err)
	}
	bundle, lifecycleCLI, err := buildRuntimeBundle(ctx, executor, workspace, workRoot, identity, target, guestRelease.Reference, filepath.Dir(mkfsErofs))
	if err != nil {
		return builtRelease{}, err
	}
	return builtRelease{bundle: bundle, lifecycleCLI: lifecycleCLI, guestRelease: guestRelease.Reference}, nil
}

func installRelease(
	ctx context.Context,
	executor commandExecutor,
	paths releasePaths,
	identity releaseIdentity,
	built builtRelease,
) (Result, error) {
	if err := runLifecycleCLI(ctx, executor, paths.workspace, built.lifecycleCLI,
		"release", "install", "--profile", string(deployment.Development), "--bundle", built.bundle); err != nil {
		return Result{}, fmt.Errorf("install development Snapflow release: %w", err)
	}
	if err := runLifecycleCLI(ctx, executor, paths.workspace, built.lifecycleCLI,
		"release", "verify", "--profile", string(deployment.Development)); err != nil {
		return Result{}, fmt.Errorf("verify activated development Snapflow release: %w", err)
	}
	installed, err := release.LoadActive(config.DevelopmentInstallationRoot, true)
	if err != nil {
		return Result{}, fmt.Errorf("read activated development Snapflow release: %w", err)
	}
	if installed.Manifest.Version != identity.version || installed.Manifest.Guest.Reference != built.guestRelease {
		return Result{}, errors.New("activated development Snapflow release identity does not match the prepared release")
	}
	return Result{
		Profile: deployment.Development, Version: identity.version,
		GuestRelease: built.guestRelease, BundleDigest: installed.BundleDigest,
		NextCommands: []string{text.DevelopmentServeTask, text.DevelopmentDoctorTask},
	}, nil
}

func validateDevelopmentHost(stateRoot, target string) error {
	if runtime.GOOS != "linux" {
		return fmt.Errorf("development Snapflow releases require Linux, not %s", runtime.GOOS)
	}
	if runtime.GOARCH != "amd64" && runtime.GOARCH != "arm64" {
		return fmt.Errorf("development Snapflow releases require amd64 or arm64, not %s", runtime.GOARCH)
	}
	for _, tool := range requiredDevelopmentTools(target) {
		if tool == "sudo" && elevation.Active() {
			continue
		}
		if _, err := exec.LookPath(tool); err != nil {
			return fmt.Errorf("required development tool %q is unavailable: %w", tool, err)
		}
	}
	if target == TargetLinux {
		if err := unix.Access(kvmDevicePath, unix.R_OK|unix.W_OK); err != nil {
			return fmt.Errorf("development KVM device %s is not readable and writable: %w", kvmDevicePath, err)
		}
	}
	available, err := diskspace.Available(stateRoot)
	if err != nil {
		return fmt.Errorf("inspect development release storage: %w", err)
	}
	if available < minimumPreparationStorageBytes {
		return fmt.Errorf(
			"development release storage has %d bytes available; at least %d required",
			available,
			minimumPreparationStorageBytes,
		)
	}
	return nil
}

func runLifecycleCLI(
	ctx context.Context,
	executor commandExecutor,
	workspace string,
	lifecycleCLI string,
	arguments ...string,
) error {
	if elevation.Active() {
		return executor.run(ctx, workspace, nil, lifecycleCLI, arguments...)
	}
	sudoArguments := append([]string{"--", lifecycleCLI}, arguments...)
	return executor.run(ctx, workspace, nil, "sudo", sudoArguments...)
}

func checkRegistry(ctx context.Context) error {
	client := &http.Client{Timeout: registryTimeout}
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, registryHealthURL, nil)
	if err != nil {
		return fmt.Errorf("create registry health request: %w", err)
	}
	response, err := client.Do(request)
	if err != nil {
		return fmt.Errorf("local OCI registry is unavailable at %s: %w", registryHealthURL, err)
	}
	closeErr := response.Body.Close()
	if closeErr != nil {
		return fmt.Errorf("close registry health response: %w", closeErr)
	}
	if response.StatusCode != http.StatusOK {
		return fmt.Errorf("local OCI registry returned HTTP %d", response.StatusCode)
	}
	return nil
}

func buildRuntimeBundle(
	ctx context.Context,
	executor commandExecutor,
	workspace, workRoot string,
	identity releaseIdentity,
	target, guestRelease, guestTools string,
) (string, string, error) {
	lifecycleCLI := filepath.Join(workRoot, text.Binary)
	guestInit := filepath.Join(workRoot, "guest-init")
	initrd := filepath.Join(workRoot, "initrd")
	buildEnvironment := []string{"CGO_ENABLED=0", "GOOS=" + TargetLinux, "GOARCH=" + runtime.GOARCH}
	lifecycleEnvironment := []string{"CGO_ENABLED=0", "GOOS=" + target, "GOARCH=" + runtime.GOARCH}
	if err := executor.run(ctx, workspace, lifecycleEnvironment, "go", "build", "-trimpath", "-ldflags=-s -w -X main.version="+identity.version, "-o", lifecycleCLI, lifecyclePackage); err != nil {
		return "", "", err
	}
	if err := executor.run(ctx, workspace, buildEnvironment, "go", "build", "-trimpath", "-ldflags=-s -w", "-o", guestInit, "./libs/microvm-go/cmd/guest-init"); err != nil {
		return "", "", err
	}
	if err := executor.run(ctx, workspace, nil, "go", "run", "./libs/microvm-go/cmd/build-initrd", "--init", guestInit, "--tools", guestTools, "--output", initrd); err != nil {
		return "", "", err
	}
	cloudHypervisor := ""
	kernelHypervisor := hyperVKernel
	if target == TargetLinux {
		downloadedAssets, err := release.FetchAssets(ctx, runtime.GOARCH, filepath.Join(workRoot, "assets"))
		if err != nil {
			return "", "", err
		}
		cloudHypervisor, kernelHypervisor = downloadedAssets.CloudHypervisor, ""
	}
	kernel, err := buildGuestKernel(ctx, executor, workspace, filepath.Join(workRoot, "guest-kernel"), kernelHypervisor)
	if err != nil {
		return "", "", err
	}
	bundle, err := release.BuildBundle(release.BundleConfig{
		Version: identity.version, Revision: identity.revision, BuiltAt: identity.builtAt,
		OS: target, Architecture: runtime.GOARCH, GuestRelease: guestRelease,
		Inputs: release.BundleInputs{
			Snapflow:        lifecycleCLI,
			CloudHypervisor: cloudHypervisor,
			Kernel:          kernel.path, KernelVersion: kernel.version, Initrd: initrd,
			Notices: filepath.Join(workspace, "apps", "snapflow", "packaging", "THIRD_PARTY_NOTICES.md"),
		},
		OutputRoot: workRoot,
	})
	if err != nil {
		return "", "", err
	}
	return bundle, lifecycleCLI, nil
}
