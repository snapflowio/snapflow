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
	"io/fs"
	"os"
	"os/exec"
	"strings"
	"syscall"

	"github.com/snapflowio/guest/internal/gitrepo/askpass"
	"github.com/snapflowio/guest/internal/guestenv"
	"github.com/snapflowio/guest/internal/shell"
)

const (
	gitDirectory         = "/git"
	gitBinary            = "/git"
	bundledCertificates  = "/ca-certificates.crt"
	configFlag           = "-c"
	directoryFlag        = "-C"
	quietFlag            = "--quiet"
	argumentSeparator    = "--"
	endOfOptions         = "--end-of-options"
	trustEveryRepository = "safe.directory=*"
	resetCredentials     = "credential.helper="
	askpassBinary        = "/askpass"
	skipTLSVerification  = "http.sslVerify=false"
	askpassVariable      = "GIT_ASKPASS="
	execPathVariable     = "GIT_EXEC_PATH="
	certificatesVariable = "GIT_SSL_CAINFO="
	noTemplates          = "GIT_TEMPLATE_DIR="
	noTerminalPrompt     = "GIT_TERMINAL_PROMPT=0"
	noOptionalLocks      = "GIT_OPTIONAL_LOCKS=0"
	stableLocale         = "LC_ALL=C"
	standardOutputLimit  = 16 << 20
	standardErrorLimit   = 64 << 10
	killedChildFragment  = "died of signal 9"
)

var errOutputTooLarge = fmt.Errorf("the output of git is larger than %d bytes", standardOutputLimit)

func certificatePaths() []string {
	return []string{
		"/etc/ssl/certs/ca-certificates.crt",
		"/etc/pki/tls/certs/ca-bundle.crt",
		"/etc/ssl/ca-bundle.pem",
		"/etc/pki/tls/cacert.pem",
		"/etc/pki/ca-trust/extracted/pem/tls-ca-bundle.pem",
		"/etc/ssl/cert.pem",
	}
}

type Credentials struct {
	Username string
	Password string
}

type command struct {
	directory       string
	credentials     *Credentials
	insecureSkipTLS bool
	environment     []string
	arguments       []string
}

type boundedOutput struct {
	bytes.Buffer

	limit     int
	truncated bool
}

func (b *boundedOutput) Write(data []byte) (int, error) {
	kept := data[:min(len(data), b.limit-b.Len())]
	b.truncated = b.truncated || len(kept) < len(data)
	if _, err := b.Buffer.Write(kept); err != nil {
		return 0, err
	}
	return len(data), nil
}

func (s *Service) git(ctx context.Context, arguments ...string) (string, error) {
	return run(ctx, command{directory: s.WorkDir, arguments: arguments})
}

func run(ctx context.Context, request command) (string, error) {
	user, err := guestenv.DefaultUser()
	if err != nil {
		return "", err
	}
	cmd := exec.CommandContext(ctx, gitBinary, request.commandLine()...)
	cmd.Dir = guestenv.WorkDir(user)
	user.Configure(cmd)
	tools, err := guestenv.AttachTools(cmd)
	if err != nil {
		return "", err
	}
	execPath := tools + gitDirectory
	cmd.Path = execPath + gitBinary
	certificates, err := certificateBundle(execPath + bundledCertificates)
	if err != nil {
		return "", err
	}
	cmd.Env = append(cmd.Env, execPathVariable+execPath, certificatesVariable+certificates,
		noTemplates, noTerminalPrompt, noOptionalLocks, stableLocale)
	if request.credentials != nil {
		cmd.Env = append(cmd.Env, askpassVariable+execPath+askpassBinary,
			askpass.UsernameVariable+"="+request.credentials.Username, askpass.PasswordVariable+"="+request.credentials.Password)
	}
	cmd.Env = append(cmd.Env, request.environment...)
	if cmd.SysProcAttr == nil {
		cmd.SysProcAttr = &syscall.SysProcAttr{}
	}
	cmd.SysProcAttr.Setpgid = true
	cmd.Cancel = func() error { return syscall.Kill(-cmd.Process.Pid, syscall.SIGTERM) }
	cmd.WaitDelay = shell.PipeDrainTimeout
	stdout := boundedOutput{limit: standardOutputLimit}
	stderr := boundedOutput{limit: standardErrorLimit}
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	if err := guestenv.Start(cmd); err != nil {
		return "", fmt.Errorf("start git: %w", err)
	}
	if err := cmd.Wait(); err != nil {
		return "", commandFailure(ctx, strings.TrimSpace(stderr.String()), strings.TrimSpace(stdout.String()), err)
	}
	if stdout.truncated {
		return "", errOutputTooLarge
	}
	return stdout.String(), nil
}

func (c command) commandLine() []string {
	line := []string{configFlag, trustEveryRepository, configFlag, resetCredentials}
	if c.insecureSkipTLS {
		line = append(line, configFlag, skipTLSVerification)
	}
	if c.directory != "" {
		line = append(line, directoryFlag, c.directory)
	}
	return append(line, c.arguments...)
}

func certificateBundle(bundled string) (string, error) {
	bundle := bundled
	err := guestenv.Enter(func() error {
		for _, path := range certificatePaths() {
			_, err := os.Stat(path)
			if err == nil {
				bundle = path
				return nil
			}
			if !errors.Is(err, fs.ErrNotExist) {
				return fmt.Errorf("find the CA certificates of the container: %w", err)
			}
		}
		return nil
	})
	return bundle, err
}

func commandFailure(ctx context.Context, stderr, stdout string, waitErr error) error {
	if ctx.Err() != nil {
		return fmt.Errorf("git stopped: %w", ctx.Err())
	}
	output := stderr
	if output == "" {
		output = stdout
	}
	if killed(waitErr, stderr) {
		return &commandError{message: strings.TrimSpace(fmt.Sprintf("git was %s. %s", ErrOutOfMemory, output)), cause: ErrOutOfMemory}
	}
	if output == "" {
		return fmt.Errorf("git failed: %w", waitErr)
	}
	return &commandError{message: "git failed: " + output, cause: causeOf(output, waitErr)}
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
