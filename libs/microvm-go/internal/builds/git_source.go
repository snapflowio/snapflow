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

package builds

import (
	"context"
	_ "embed"
	"encoding/base64"
	"errors"
	"fmt"
	"net/url"
	"regexp"
	"strconv"
	"time"

	"github.com/moby/buildkit/client"
	"github.com/moby/buildkit/client/llb"
	gatewaypb "github.com/moby/buildkit/frontend/gateway/pb"
	"github.com/moby/buildkit/session"
	"github.com/moby/buildkit/session/secrets/secretsprovider"
	"github.com/moby/buildkit/util/gitutil"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
)

const (
	gitHeaderSecret       = "snapflow-git-header"
	gitCredentialSecret   = "snapflow-git-credential"
	gitScriptMount        = "/snapflow"
	gitExtrasFile         = "/git-extras.sh"
	gitCredentialPath     = "/run/secrets/git-credential"
	gitOriginVariable     = "GIT_ORIGIN"
	gitSubmodulesVariable = "GIT_SUBMODULES"
	gitLFSVariable        = "GIT_LFS"
	shellBinary           = "/bin/sh"
	sourceMount           = "/source"
	operationFetchSource  = "fetch the build source"
)

//go:embed scripts/git-extras.sh
var gitExtrasScript string

var gitCommitPattern = regexp.MustCompile(`^(?:[0-9a-f]{40}|[0-9a-f]{64})$`)

type gitSource struct {
	microvm.BuildGitSource
	remote *gitutil.GitURL
}

func invalidSourcef(format string, args ...any) error {
	return microvm.Errorf(microvm.CodeInvalidRequest, operationFetchSource, format, args...)
}

func newGitSource(request microvm.BuildGitSource) (gitSource, error) {
	remote, err := gitutil.ParseURL(request.URL)
	if err != nil {
		return gitSource{}, invalidSourcef("the git repository address is not valid")
	}
	if !gitCommitPattern.MatchString(request.Commit) {
		return gitSource{}, invalidSourcef("the git commit must be a full commit hash")
	}
	if remote.User != nil {
		if _, hasPassword := remote.User.Password(); hasPassword {
			return gitSource{}, invalidSourcef("the git repository address must not contain a credential")
		}
	}
	if remote.Scheme != gitutil.HTTPProtocol && remote.Scheme != gitutil.HTTPSProtocol {
		return gitSource{}, invalidSourcef("git repositories are fetched over HTTPS, not %s", remote.Scheme)
	}
	return gitSource{BuildGitSource: request, remote: remote}, nil
}

func basicCredential(basic microvm.BuildGitHTTPAuthentication) string {
	return base64.StdEncoding.EncodeToString([]byte(basic.Username + ":" + basic.Password))
}

func (source gitSource) attachables() []session.Attachable {
	values := make(map[string][]byte)
	if basic := source.Authentication; basic != nil {
		values[gitHeaderSecret] = []byte("Basic " + basicCredential(*basic))
		values[gitCredentialSecret] = []byte("username=" + basic.Username + "\npassword=" + basic.Password + "\n")
	}
	return []session.Attachable{secretsprovider.FromMap(values)}
}

func (source gitSource) state() llb.State {
	extras := source.Submodules || source.LFS
	options := []llb.GitOption{
		llb.GitRef(source.Commit),
		llb.GitChecksum(source.Commit),
		llb.GitSkipSubmodules(),
		llb.WithCustomName("[source] fetch " + source.Commit),
	}
	if source.Authentication != nil {
		options = append(options, llb.AuthHeaderSecret(gitHeaderSecret))
	}
	if extras {
		options = append(options, llb.KeepGitDir())
	}
	checkout := llb.Git(source.URL, "", options...)
	if !extras {
		return checkout
	}
	return source.withExtras(checkout)
}

func (source gitSource) withExtras(checkout llb.State) llb.State {
	options := []llb.RunOption{
		llb.Args([]string{shellBinary, gitScriptMount + gitExtrasFile}),
		llb.AddEnv(gitSubmodulesVariable, strconv.FormatBool(source.Submodules)),
		llb.AddEnv(gitLFSVariable, strconv.FormatBool(source.LFS)),
		llb.WithCustomName("[source] fetch submodules and large files"),
	}
	if source.Authentication != nil {
		origin := url.URL{Scheme: source.remote.Scheme, Host: source.remote.Host}
		options = append(options,
			llb.AddEnv(gitOriginVariable, origin.String()),
			llb.AddSecret(gitCredentialPath, llb.SecretID(gitCredentialSecret)),
		)
	}
	exec := llb.Image(microvm.BuildGitImage).Run(options...)
	exec.AddMount(gitScriptMount, llb.Scratch().File(llb.Mkfile(gitExtrasFile, planningScriptMode, []byte(gitExtrasScript))), llb.Readonly)
	return exec.AddMount(sourceMount, checkout)
}

func (source gitSource) expired(now time.Time) bool {
	basic := source.Authentication
	return basic != nil && basic.ExpiresAt != nil && !now.Before(*basic.ExpiresAt)
}

func (source gitSource) expiredError(cause error) error {
	return microvm.WithCause(
		microvm.CodeBuildSourceUnavailable, operationFetchSource,
		fmt.Sprintf("the git access token expired at %s before the source was fetched; deploy again to get a new one",
			source.Authentication.ExpiresAt.UTC().Format(time.RFC3339)),
		cause,
	)
}

func openGitSource(request microvm.BuildGitSource) (gitSource, []session.Attachable, error) {
	source, err := newGitSource(request)
	if err != nil {
		return gitSource{}, nil, err
	}
	if source.expired(time.Now()) {
		return gitSource{}, nil, source.expiredError(errors.New("expired git access token"))
	}
	return source, source.attachables(), nil
}

func (source gitSource) fetchError(ctx context.Context, err error) error {
	if err != nil && ctx.Err() == nil && source.expired(time.Now()) && !explainsSourceFailure(err) {
		return source.expiredError(err)
	}
	var exit *gatewaypb.ExitError
	if ctx.Err() == nil && errors.As(err, &exit) {
		return microvm.WithCause(
			microvm.CodeInvalidBuildContext, operationFetchSource,
			"the submodules or Git LFS files of the repository could not be fetched; the build log names the one that failed. "+
				"Check that its address is right and that the account or key can read it",
			err,
		)
	}
	return sourceFetchError(ctx, err)
}

func explainsSourceFailure(err error) bool {
	return microvm.HasCode(err, microvm.CodeInvalidBuildContext) || admission.IsInsufficient(err)
}

func sourceFetchError(ctx context.Context, err error) error {
	if err == nil || ctx.Err() != nil || explainsSourceFailure(err) {
		return err
	}
	return &microvm.Error{Code: microvm.CodeBuildSourceUnavailable, Op: operationFetchSource, Err: err}
}

func (run buildRun) fetchGit(ctx context.Context, request microvm.BuildGitSource) error {
	source, attached, err := openGitSource(request)
	if err != nil {
		return err
	}
	err = run.export(ctx, source.state(), client.SolveOpt{Session: attached}, run.job.workspace.context, archiveLimits{
		subject:      contextSubject,
		bytes:        run.config.contextBytes(),
		entries:      run.config.MaxContextEntries,
		foreignLinks: true,
	})
	return source.fetchError(ctx, err)
}
