// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package registry

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"sync"

	"github.com/distribution/distribution/v3/configuration"
	"github.com/distribution/distribution/v3/registry/auth"
	"github.com/snapflowio/common-go/pkg/httpserver"
	"github.com/snapflowio/snapshot-manager/internal/access"
	"github.com/snapflowio/snapshot-manager/internal/directupload"
	"github.com/snapflowio/snapshot-manager/internal/registrystore"
)

const (
	storageDirMode     = 0o755
	maximumHeaderBytes = 64 << 10
)

type Server struct {
	config       Config
	logger       *slog.Logger
	version      string
	writes       *registrystore.WriteGate
	distribution *configuration.Configuration
	mirror       *configuration.Configuration
	mirrorTags   *mirrorTags
	uploads      *directupload.Service
	access       auth.AccessController
	http         *http.Server
	stopKeys     context.CancelFunc
	drainOnce    sync.Once
	drainErr     error
}

func New(cfg Config, logger *slog.Logger, version string, writes *registrystore.WriteGate) (*Server, error) {
	if err := access.Register(); err != nil {
		return nil, err
	}
	if cfg.Storage.Driver() == StorageDriverFilesystem {
		if err := os.MkdirAll(cfg.Storage.Directory, storageDirMode); err != nil {
			return nil, fmt.Errorf("failed to create storage directory: %w", err)
		}
	}
	keysContext, stopKeys := context.WithCancel(context.Background())
	server := &Server{
		config:     cfg,
		logger:     logger,
		version:    version,
		writes:     writes,
		mirrorTags: newMirrorTags(),
		http: &http.Server{
			Addr:              cfg.Addr,
			ReadHeaderTimeout: httpserver.ReadHeaderTimeout,
			IdleTimeout:       httpserver.IdleTimeout,
			MaxHeaderBytes:    maximumHeaderBytes,
		},
		stopKeys: stopKeys,
	}
	if err := server.configure(keysContext); err != nil {
		stopKeys()
		return nil, err
	}
	return server, nil
}

func (server *Server) configure(keysContext context.Context) error {
	verifier, err := access.NewVerifier(keysContext, server.config.Auth.JWKSURL, server.logger)
	if err != nil {
		return err
	}
	server.access, err = auth.GetAccessController(access.Name, access.Parameters(verifier))
	if err != nil {
		return fmt.Errorf("create registry access controller: %w", err)
	}
	server.distribution, err = distributionConfiguration(server.config, verifier)
	if err != nil {
		return err
	}
	server.mirror, err = mirrorConfiguration(server.config, verifier)
	if err != nil {
		return err
	}
	if server.config.Storage.DirectUploads() {
		server.uploads, err = server.newDirectUploads(keysContext)
	}
	return err
}

func (server *Server) Run(ctx context.Context) error {
	server.http.Handler = server.handler(ctx)
	server.logger.Info(
		"Snapflow snapshot-manager started",
		slog.String("version", server.version),
		slog.String("addr", server.config.Addr),
		slog.Any("storage", storageInfo(server.distribution.Storage)),
	)

	served := make(chan error, 1)
	go func() { served <- server.serve() }()

	select {
	case err := <-served:
		return err
	case <-ctx.Done():
		return server.Drain(context.WithoutCancel(ctx))
	}
}

func (server *Server) Drain(ctx context.Context) error {
	server.drainOnce.Do(func() {
		server.drainErr = server.shutdown(ctx)
	})
	return server.drainErr
}

func (server *Server) shutdown(ctx context.Context) error {
	defer server.stopKeys()
	server.logger.InfoContext(ctx, "Shutting down Snapflow snapshot-manager...")
	drainContext, cancel := context.WithTimeout(ctx, server.config.DrainTimeout)
	defer cancel()
	err := server.http.Shutdown(drainContext)
	if err == nil {
		return nil
	}
	if drainContext.Err() == nil {
		return fmt.Errorf("drain registry server: %w", err)
	}
	server.logger.WarnContext(ctx, "Registry drain did not finish in time, closing remaining connections",
		slog.Duration("drain_timeout", server.config.DrainTimeout))
	if closeErr := server.http.Close(); closeErr != nil {
		return fmt.Errorf("close registry server: %w", closeErr)
	}
	return nil
}

func (server *Server) serve() error {
	if err := server.http.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		return fmt.Errorf("server error: %w", err)
	}
	return nil
}
