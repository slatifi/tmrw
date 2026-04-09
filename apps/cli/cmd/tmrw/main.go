package main

import (
	"log"

	tea "charm.land/bubbletea/v2"
	"github.com/slatifi/tmrw/apps/cli/internal/config"
	"github.com/slatifi/tmrw/apps/cli/internal/ui/components/common"
	"github.com/slatifi/tmrw/apps/cli/internal/ui/pages/configform"
	"github.com/slatifi/tmrw/apps/cli/internal/ui/pages/deploy"
	"github.com/slatifi/tmrw/apps/cli/internal/ui/pages/menu"
	"github.com/slatifi/tmrw/apps/cli/internal/ui/pages/resumeform"
	"github.com/slatifi/tmrw/apps/cli/internal/ui/pages/startform"
	"github.com/slatifi/tmrw/apps/cli/internal/ui/pages/stopform"
)

type view int

const (
	viewBoot view = iota
	viewConfig
	viewMenu
	viewDeploy
	viewStart
	viewResume
	viewStop
	viewError
)

type configMissingMsg struct{}
type configLoadedMsg struct{ Config *config.Config }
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
	return configLoadedMsg{Config: config}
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
	return tea.Batch(m.syncViewSize(v), m.views[v].Init(), func() tea.Msg {
		return changeViewMsg{view: v}
	})
}

func (m model) setupConfigDependantViews(cfg *config.Config) (model, tea.Cmd) {
	m.config = cfg
	m.views[viewDeploy] = deploy.New(m.config)
	m.views[viewResume] = resumeform.New(m.config)
	m.views[viewStop] = stopform.New(m.config)
	m.views[viewStart] = startform.New(m.config)

	cmds := make([]tea.Cmd, 4)
	cmds[0] = m.syncViewSize(viewResume)
	cmds[1] = m.syncViewSize(viewDeploy)
	cmds[2] = m.syncViewSize(viewStop)
	cmds[3] = m.syncViewSize(viewStart)

	return m, tea.Batch(cmds...)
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
		m, sizeCmd := m.setupConfigDependantViews(msg.Config)
		navCmd := m.setActiveView(viewMenu)
		return m, tea.Batch(sizeCmd, navCmd)

	case configform.SavedMsg:
		m, sizeCmd := m.setupConfigDependantViews(msg.Config)
		navCmd := m.setActiveView(viewMenu)
		return m, tea.Batch(sizeCmd, navCmd)

	case menu.DeployNavigateMsg:
		return m, m.setActiveView(viewDeploy)

	case menu.ConfigNavigateMsg:
		m.views[viewConfig] = configform.NewFromConfig(m.config)
		return m, m.setActiveView(viewConfig)

	case menu.StartNavigateMsg:
		return m, m.setActiveView(viewStart)

	case menu.ResumeNavigateMsg:
		return m, m.setActiveView(viewResume)

	case menu.StopNavigateMsg:
		return m, m.setActiveView(viewStop)

	case menu.ShowSuccessMsg:
		child, cmd := m.views[viewMenu].Update(msg)
		m.views[viewMenu] = child
		return m, cmd

	case common.NavigateBackMsg:
		return m, m.setActiveView(viewMenu)

	case deploy.DeploySuccessMsg:
		successCmd := menu.SetSuccessMessage("Successfully deployed " + msg.Path + "!")
		navCmd := m.setActiveView(viewMenu)

		m.views[viewDeploy] = deploy.New(m.config)
		sizeCmd := m.syncViewSize(viewDeploy)
		return m, tea.Batch(successCmd, navCmd, sizeCmd)

	case resumeform.SuccessMsg:
		navCmd := m.setActiveView(viewMenu)
		successCmd := menu.SetSuccessMessage("Guideline resumed successfully!")
		return m, tea.Batch(navCmd, successCmd)

	case stopform.SuccessMsg:
		navCmd := m.setActiveView(viewMenu)
		successCmd := menu.SetSuccessMessage("Guideline stopped successfully!")
		return m, tea.Batch(navCmd, successCmd)

	case startform.SuccessMsg:
		navCmd := m.setActiveView(viewMenu)
		successCmd := menu.SetSuccessMessage(msg.Text)
		return m, tea.Batch(navCmd, successCmd)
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
		s = "Loading (meep zorb)..."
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
