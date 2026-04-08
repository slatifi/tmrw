package config

import (
	"fmt"
	"net/url"
	"strings"

	"github.com/slatifi/tmrw/apps/cli/internal/camunda"
)

type Config struct {
	URL      string
	Username string
	Password string
}

func (c *Config) Complete() bool {
	return c.URL != "" && c.Username != "" && c.Password != ""
}

func (c *Config) String() string {
	return fmt.Sprintf("%s:%s@%s", c.Username, strings.Repeat("*", len(c.Password)), c.URL)
}

func (c *Config) Validate() error {
	if !c.Complete() {
		return fmt.Errorf("config is incomplete")
	}

	parsedUrl, err := url.ParseRequestURI(c.URL)
	if err != nil {
		return fmt.Errorf("invalid URL: %w", err)
	}
	urlStr := parsedUrl.Scheme + "://" + parsedUrl.Host

	client, err := camunda.NewClient(urlStr, c.Username, c.Password)

	if err != nil {
		return fmt.Errorf("failed to create camunda client: %w", err)
	}

	if err := client.CheckStatus(); err != nil {
		return fmt.Errorf("failed to connect to camunda cluster: %w", err)
	}

	if err := client.CheckAuth(); err != nil {
		return fmt.Errorf("failed to authenticate with camunda cluster: %w", err)
	}

	return nil
}

func (c *Config) NewCamundaClient() (*camunda.Client, error) {
	return camunda.NewClient(c.URL, c.Username, c.Password)
}
