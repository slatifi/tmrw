package resumeform

import (
	"fmt"

	tea "charm.land/bubbletea/v2"
	"github.com/slatifi/tmrw/apps/cli/internal/config"
	"github.com/slatifi/tmrw/apps/cli/internal/ui/components/guidelineform"
)

type SuccessMsg struct{ Text string }

func (m SuccessMsg) String() string { return m.Text }

type Model struct {
	form guidelineform.Model
}

func New(cfg *config.Config) Model {
	f := guidelineform.New(guidelineform.Config{
		Title:              "Resume guideline execution",
		ActionLoadingText:  "Resuming guideline execution...",
		LoadGuidelinesFunc: guidelineform.DefaultLoadGuidelineFunc(cfg),
		SubmitFunc: func(msg guidelineform.SubmitMsg) error {
			client, err := cfg.NewCamundaClient()
			if err != nil {
				return err
			}
			return client.ResumeGuideline(msg.GuidelineID, msg.PatientID)
		},
		SuccessTextFunc: func(msg guidelineform.SubmitMsg) string {
			return fmt.Sprintf("Resumed guideline %q for patient %s.", msg.GuidelineName, msg.PatientID)
		},
	})

	return Model{form: f}
}

func (m Model) Init() tea.Cmd {
	return m.form.Init()
}

func (m Model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case guidelineform.SuccessMsg:
		return m, func() tea.Msg { return SuccessMsg{Text: msg.Text} }
	}

	next, cmd := m.form.Update(msg)
	m.form = next.(guidelineform.Model)
	return m, cmd
}

func (m Model) View() tea.View {
	return m.form.View()
}
