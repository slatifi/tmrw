package resumeform

import (
	"strconv"

	tea "charm.land/bubbletea/v2"
	"github.com/slatifi/tmrw/apps/cli/internal/config"
	"github.com/slatifi/tmrw/apps/cli/internal/ui/components/form"
)

type SuccessMsg struct{}

type resumeOkMsg struct{}
type resumeErrMsg struct{ Err error }

type Model struct {
	config *config.Config
	form   form.Model
}

func New(cfg *config.Config) Model {
	f := form.New(form.Config{
		Title:           "Resume guideline execution",
		Description:     "Please enter the following information to resume the execution of a guideline:",
		CanNavigateBack: true,
		LoadingText:     "Resuming guideline execution...",
		Fields: []form.Field{
			{Key: "guideline_id", Label: "Guideline ID", Placeholder: "Guideline ID"},
			{Key: "patient_id", Label: "Patient ID", Placeholder: "Patient ID"},
		},
	})

	return Model{
		config: cfg,
		form:   f,
	}
}

func (m Model) Init() tea.Cmd {
	return m.form.Init()
}

func (m Model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case form.SubmitMsg:
		gidRaw := msg.Values["guideline_id"]
		patientID := msg.Values["patient_id"]

		if gidRaw == "" || patientID == "" {
			return m, tea.Batch(form.SetLoading(false), form.SetError("All fields are required"))
		}

		gid, err := strconv.Atoi(gidRaw)
		if err != nil {
			return m, tea.Batch(form.SetLoading(false), form.SetError("Guideline ID must be a number"))
		}

		cmd := func() tea.Msg {
			client, err := m.config.NewCamundaClient()
			if err != nil {
				return resumeErrMsg{Err: err}
			}
			if err := client.ResumeGuideline(gid, patientID); err != nil {
				return resumeErrMsg{Err: err}
			}
			return resumeOkMsg{}
		}
		return m, tea.Batch(form.ClearError(), form.SetLoading(true), cmd)

	case resumeErrMsg:
		return m, tea.Batch(form.SetLoading(false), form.SetError(msg.Err.Error()))

	case resumeOkMsg:
		return m, tea.Batch(
			form.SetLoading(false),
			form.Reset(),
			func() tea.Msg { return SuccessMsg{} },
		)
	}

	next, cmd := m.form.Update(msg)
	m.form = next.(form.Model)
	return m, cmd
}

func (m Model) View() tea.View {
	return m.form.View()
}
