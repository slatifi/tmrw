package main

import (
	"log"

	tea "charm.land/bubbletea/v2"
	"github.com/slatifi/tmrw/apps/cli/internal/config"
	"github.com/slatifi/tmrw/apps/cli/internal/ui/common"
	"github.com/slatifi/tmrw/apps/cli/internal/ui/configform"
	"github.com/slatifi/tmrw/apps/cli/internal/ui/deploy"
	"github.com/slatifi/tmrw/apps/cli/internal/ui/menu"
)

type view int

const (
	viewBoot view = iota
	viewConfig
	viewMenu
	viewDeploy
	viewError
)

type configMissingMsg struct{}
type configLoadedMsg struct{ cfg *config.Config }
type changeViewMsg struct{ view view }

type model struct {
	views      map[view]tea.Model
	activeView view
	config     *config.Config
	err        error
	width      int
	height     int
}

func New() model {
	views := make(map[view]tea.Model)
	views[viewConfig] = configform.New()
	views[viewMenu] = menu.New()

	return model{
		activeView: viewBoot,
		views:      views,
	}
}

func loadConfig() tea.Msg {
	if ok := config.ConfigExists(); !ok {
		return configMissingMsg{}
	}

	config, err := config.LoadConfig()

	if err != nil {
		return configMissingMsg{}
	}
	return configLoadedMsg{cfg: config}
}

func (m model) syncViewSize(v view) tea.Cmd {
	if m.width != 0 && m.height != 0 {
		var cmd tea.Cmd
		m.views[v], cmd = m.views[v].Update(tea.WindowSizeMsg{Width: m.width, Height: m.height})
		return cmd
	}
	return nil
}

func (m model) setActiveView(v view) tea.Cmd {
	return tea.Batch(m.syncViewSize(v), func() tea.Msg {
		return changeViewMsg{view: v}
	})
}

func (m model) setupDeployView(cfg *config.Config) (model, tea.Cmd) {
	m.config = cfg
	m.views[viewDeploy] = deploy.New(m.config)
	return m, m.syncViewSize(viewDeploy)
}

func (m model) Init() tea.Cmd {
	return loadConfig
}

func (m model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case tea.WindowSizeMsg:
		m.width = msg.Width
		m.height = msg.Height
		if _, ok := m.views[m.activeView]; ok {
			child, cmd := m.views[m.activeView].Update(msg)
			m.views[m.activeView] = child
			return m, cmd
		}
		return m, nil

	case tea.KeyPressMsg:
		switch msg.String() {
		case "ctrl+c":
			return m, tea.Quit
		}

	case changeViewMsg:
		m.activeView = msg.view
		return m, nil

	case configMissingMsg:
		return m, m.setActiveView(viewConfig)

	case configLoadedMsg:
		m, sizeCmd := m.setupDeployView(msg.cfg)
		navCmd := m.setActiveView(viewMenu)
		return m, tea.Batch(sizeCmd, navCmd)

	case configform.SavedMsg:
		m, sizeCmd := m.setupDeployView(msg.Config)
		navCmd := m.setActiveView(viewMenu)
		return m, tea.Batch(sizeCmd, navCmd)

	case menu.DeployNavigateMsg:
		navCmd := m.setActiveView(viewDeploy)
		return m, tea.Batch(navCmd, m.views[viewDeploy].Init())

	case common.NavigateBackMsg:
		return m, m.setActiveView(viewMenu)

	case deploy.DeploySuccessMsg:
		navCmd := m.setActiveView(viewMenu)
		m, sizeCmd := m.setupDeployView(m.config)

		child, cmd := m.views[viewMenu].Update(msg)
		m.views[viewMenu] = child
		return m, tea.Batch(cmd, navCmd, sizeCmd)
	}

	if _, ok := m.views[m.activeView]; ok {
		child, cmd := m.views[m.activeView].Update(msg)
		m.views[m.activeView] = child
		return m, cmd
	}

	return m, nil
}

func (m model) View() tea.View {
	var s string
	switch m.activeView {
	case viewBoot:
		s = "Loading (meeb zorb)..."
	default:
		if v, ok := m.views[m.activeView]; ok {
			v := v.View()
			v.AltScreen = true
			return v
		}
		s = "Unknown view"
	}

	v := common.RenderShell(common.ShellOptions{
		Style: common.ScreenStyle,
		Body:  s,
	})
	v.AltScreen = true
	return v
}

func main() {
	p := tea.NewProgram(New())
	if _, err := p.Run(); err != nil {
		log.Fatal(err)
	}
}
