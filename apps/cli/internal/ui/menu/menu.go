package menu

import (
	"strings"

	"charm.land/bubbles/v2/list"
	tea "charm.land/bubbletea/v2"
	"github.com/slatifi/tmrw/apps/cli/internal/ui/common"
	"github.com/slatifi/tmrw/apps/cli/internal/ui/deploy"
)

type DeployNavigateMsg struct{}

type action int

const (
	actionDeploy action = iota
	actionProcessInstances
)

type item struct {
	action action
	title  string
	desc   string
}

func (i item) Title() string       { return i.title }
func (i item) Description() string { return i.desc }
func (i item) FilterValue() string { return i.title }

type Model struct {
	list    list.Model
	success string
}

func New() Model {
	m := Model{}
	items := []list.Item{
		item{action: actionDeploy, title: "Deploy", desc: "Deploy a TMRW BPMN zip file to Camunda"},
		item{action: actionProcessInstances, title: "Process Instances", desc: "View and manage process instances"},
	}

	m.list = list.New(items, list.NewDefaultDelegate(), 0, 0)
	m.list.Title = "Main Menu"
	return m
}

func (m Model) Init() tea.Cmd {
	return nil
}

func (m Model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case tea.KeyPressMsg:
		if msg.String() == "ctrl+c" {
			return m, tea.Quit
		} else if msg.String() == "enter" {
			switch m.list.SelectedItem().(item).action {
			case actionDeploy:
				return m, func() tea.Msg { return DeployNavigateMsg{} }
			}
		} else {
			m.success = ""
		}
	case tea.WindowSizeMsg:
		width, height := common.ShellBodySize(msg.Width, msg.Height, common.ScreenStyle, "")
		m.list.SetSize(width, height)
	case deploy.DeploySuccessMsg:
		m.success = "Successfully deployed " + msg.Path
	}

	var cmd tea.Cmd
	m.list, cmd = m.list.Update(msg)
	return m, cmd
}

func (m Model) View() tea.View {
	var body strings.Builder

	if m.success != "" {
		body.WriteString(common.SuccessStyle.Render(m.success) + "\n\n")
	}
	body.WriteString(m.list.View())

	return common.RenderShell(common.ShellOptions{
		Style: common.ScreenStyle,
		Body:  body.String(),
	})
}
