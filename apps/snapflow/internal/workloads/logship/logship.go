// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
package logship

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/presigned"
	"github.com/snapflowio/snapflow/internal/network/control"
	"golang.org/x/sync/errgroup"
)

const (
	componentName      = "log_shipper"
	spoolDirectoryName = "log-spool"
	inventoryInterval  = 5 * time.Second
	uploadRetryDelay   = 5 * time.Second
	tailRestartDelay   = 2 * time.Second
)

type Runtime interface {
	Inventory(ctx context.Context) ([]microvm.Observation, error)
	StatusChanged() <-chan struct{}
	Logs(ctx context.Context, id string, cursor microvm.LogCursor) (microvm.LogStream, error)
}

type LocalWorkloads interface {
	Local(workloadID string) bool
}

type Config struct {
	DataDirectory string
}

type Dependencies struct {
	Runtime Runtime
	Local   LocalWorkloads
	Client  *control.Client
}

type Shipper struct {
	log      *slog.Logger
	runtime  Runtime
	local    LocalWorkloads
	client   *control.Client
	spool    *spool
	uploads  *presigned.Client
	waiters  *shipWaiters
	live     *liveTails
	tailers  map[string]*tailer
	tailerMu sync.Mutex
}

func New(cfg Config, deps Dependencies) (*Shipper, error) {
	if deps.Runtime == nil || deps.Local == nil || deps.Client == nil {
		return nil, errors.New("log shipper needs the workload runtime, the local workloads and the control-plane client")
	}
	root := filepath.Join(strings.TrimSpace(cfg.DataDirectory), spoolDirectoryName)
	if !filepath.IsAbs(root) {
		return nil, errors.New("log spool directory must be absolute")
	}
	log := slog.Default().With(slog.String("component", componentName))
	spooled, err := openSpool(log, root)
	if err != nil {
		return nil, err
	}
	uploads, err := presigned.New(nil)
	if err != nil {
		return nil, err
	}
	return &Shipper{
		log:     log,
		runtime: deps.Runtime,
		local:   deps.Local,
		client:  deps.Client,
		spool:   spooled,
		uploads: uploads,
		waiters: newShipWaiters(),
		live:    newLiveTails(),
		tailers: make(map[string]*tailer),
	}, nil
}

func (s *Shipper) Run(ctx context.Context) error {
	group, groupCtx := errgroup.WithContext(ctx)
	group.Go(func() error { return s.ship(groupCtx) })
	group.Go(func() error { return s.superviseWorkloads(groupCtx) })
	if err := group.Wait(); err != nil {
		return fmt.Errorf("ship logs: %w", err)
	}
	return nil
}

func (s *Shipper) LiveTailHandler(reference string) (http.Handler, error) {
	return s.live.handler(reference)
}
