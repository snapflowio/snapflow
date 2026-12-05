// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package gitrepo

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"os/exec"
	"strings"
	"syscall"

	"github.com/go-git/go-git/v5"
	"github.com/go-git/go-git/v5/plumbing"
	"github.com/go-git/go-git/v5/plumbing/transport"
	githttp "github.com/go-git/go-git/v5/plumbing/transport/http"
	"github.com/snapflowio/guest/internal/common"
	"github.com/snapflowio/guest/internal/sandbox"
)

const (
	gitExecutable          = "git"
	configFlag             = "-c"
	directoryFlag          = "-C"
	quietFlag              = "--quiet"
	argumentSeparator      = "--"
	originRemote           = "origin"
	currentBranch          = "HEAD"
	fastForwardOnlyFlag    = "--ff-only"
	credentialHelperReset  = "credential.helper="
	credentialHelper       = `credential.helper=!f() { test "$1" = get || exit 0; printf 'username=%s\npassword=%s\n' "$SNAPFLOW_GIT_USERNAME" "$SNAPFLOW_GIT_PASSWORD"; }; f`
	usernameVariable       = "SNAPFLOW_GIT_USERNAME="
	passwordVariable       = "SNAPFLOW_GIT_PASSWORD="
	sslVerifyDisabled      = "http.sslVerify=false"
	stableLocale           = "LC_ALL=C"
	terminalPromptDisabled = "GIT_TERMINAL_PROMPT=0"
	gitOutputLimit         = 64 << 10
	killedChildFragment    = "died of signal 9"
)

var ErrOutOfMemory = errors.New("killed, most likely because the sandbox ran out of memory")

type cliFailure struct {
	fragment string
	cause    error
}

func cliFailures() []cliFailure {
	return []cliFailure{
		{fragment: "Authentication failed", cause: transport.ErrAuthenticationRequired},
		{fragment: "could not read Username", cause: transport.ErrAuthenticationRequired},
		{fragment: "could not read Password", cause: transport.ErrAuthenticationRequired},
		{fragment: "returned error: 401", cause: transport.ErrAuthenticationRequired},
		{fragment: "returned error: 403", cause: transport.ErrAuthorizationFailed},
		{fragment: "returned error: 404", cause: transport.ErrRepositoryNotFound},
		{fragment: "Repository not found", cause: transport.ErrRepositoryNotFound},
		{fragment: "does not appear to be a git repository", cause: transport.ErrRepositoryNotFound},
		{fragment: "not a git repository", cause: git.ErrRepositoryNotExists},
		{fragment: "not found in upstream", cause: git.ErrBranchNotFound},
		{fragment: "couldn't find remote ref", cause: git.ErrBranchNotFound},
		{fragment: "invalid reference", cause: plumbing.ErrReferenceNotFound},
		{fragment: "reference is not a tree", cause: plumbing.ErrReferenceNotFound},
		{fragment: "unable to read tree", cause: plumbing.ErrReferenceNotFound},
		{fragment: "already exists and is not an empty directory", cause: git.ErrRepositoryAlreadyExists},
		{fragment: "[rejected]", cause: git.ErrNonFastForwardUpdate},
		{fragment: "Not possible to fast-forward", cause: git.ErrFastForwardMergeNotPossible},
		{fragment: "would be overwritten", cause: git.ErrWorktreeNotClean},
	}
}

type commandError struct {
	message string
	cause   error
}

func (e *commandError) Error() string {
	return e.message
}

func (e *commandError) Unwrap() error {
	return e.cause
}

type boundedOutput struct {
	bytes.Buffer
}

func (b *boundedOutput) Write(data []byte) (int, error) {
	room := max(gitOutputLimit-b.Len(), 0)
	if _, err := b.Buffer.Write(data[:min(len(data), room)]); err != nil {
		return 0, err
	}
	return len(data), nil
}

type gitCommand struct {
	dir             string
	auth            *githttp.BasicAuth
	insecureSkipTLS bool
	args            []string
}

func cliInstalled() bool {
	_, err := exec.LookPath(gitExecutable)
	return err == nil
}

func runGit(ctx context.Context, request gitCommand) (string, error) {
	user, err := sandbox.DefaultUser()
	if err != nil {
		return "", err
	}
	args := []string{configFlag, credentialHelperReset}
	if request.auth != nil {
		args = append(args, configFlag, credentialHelper)
	}
	if request.insecureSkipTLS {
		args = append(args, configFlag, sslVerifyDisabled)
	}
	if request.dir != "" {
		args = append(args, directoryFlag, request.dir)
	}
	cmd := exec.CommandContext(ctx, gitExecutable, append(args, request.args...)...)
	user.Configure(cmd)
	cmd.Env = append(cmd.Env, stableLocale, terminalPromptDisabled)
	if request.auth != nil {
		cmd.Env = append(cmd.Env, usernameVariable+request.auth.Username, passwordVariable+request.auth.Password)
	}
	if cmd.SysProcAttr == nil {
		cmd.SysProcAttr = &syscall.SysProcAttr{}
	}
	cmd.SysProcAttr.Setpgid = true
	cmd.Cancel = func() error { return syscall.Kill(-cmd.Process.Pid, syscall.SIGTERM) }
	cmd.WaitDelay = common.PipeDrainTimeout
	var stdout, stderr boundedOutput
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	if err := cmd.Start(); err != nil {
		return "", fmt.Errorf("start git %s: %w", request.args[0], err)
	}
	sandbox.ReleaseOOMProtection(cmd.Process.Pid)
	if err := cmd.Wait(); err != nil {
		return "", commandFailure(ctx, request.args[0], strings.TrimSpace(stderr.String()), err)
	}
	return stdout.String(), nil
}

func commandFailure(ctx context.Context, operation, stderr string, waitErr error) error {
	if ctx.Err() != nil {
		return fmt.Errorf("git %s stopped: %w", operation, ctx.Err())
	}
	if killed(waitErr, stderr) {
		message := fmt.Sprintf("git %s was %s", operation, ErrOutOfMemory)
		if stderr != "" {
			message = fmt.Sprintf("%s: %s", message, stderr)
		}
		return &commandError{message: message, cause: ErrOutOfMemory}
	}
	if stderr == "" {
		return fmt.Errorf("git %s failed: %w", operation, waitErr)
	}
	message := fmt.Sprintf("git %s failed: %s", operation, stderr)
	for _, failure := range cliFailures() {
		if strings.Contains(stderr, failure.fragment) {
			return &commandError{message: message, cause: failure.cause}
		}
	}
	return &commandError{message: message, cause: waitErr}
}

func killed(waitErr error, stderr string) bool {
	var exitErr *exec.ExitError
	if errors.As(waitErr, &exitErr) {
		if status, ok := exitErr.Sys().(syscall.WaitStatus); ok && status.Signaled() && status.Signal() == syscall.SIGKILL {
			return true
		}
	}
	return strings.Contains(stderr, killedChildFragment)
}
