export const choiceForm = (
	guidelineId: string,
	choiceId: string,
	choices: { value: string; label: string }[]
) => {
	return {
		components: [
			{
				label: 'Treatment choice',
				values: choices,
				type: 'radio',
				layout: {
					row: 'Row_1',
					columns: null
				},
				id: 'Field_choice',
				key: `choice_${choiceId}`
			}
		],
		type: 'default',
		id: `guideline_${guidelineId}_choice_${choiceId}_form`,
		executionPlatform: 'Camunda Cloud',
		executionPlatformVersion: '8.7.0',
		exporter: {
			name: 'Camunda Modeler',
			version: '5.37.0'
		},
		schemaVersion: 18
	};
};

export const gatherForm = (guidelineId: string) => {
	return {
		components: [
			{
				label: 'Patient ID',
				type: 'textfield',
				layout: {
					row: 'Row_1',
					columns: null
				},
				id: 'Field_patientId',
				key: 'patientId'
			},
			{
				type: 'separator',
				layout: {
					row: 'Row_2',
					columns: null
				},
				id: 'Field_separator'
			},
			{
				text: 'Patient history/demographics',
				type: 'text',
				layout: {
					row: 'Row_3',
					columns: null
				},
				id: 'Field_history'
			},
			{
				label: 'Age',
				type: 'number',
				layout: {
					row: 'Row_4',
					columns: null
				},
				id: 'Field_age',
				key: 'age',
				decimalDigits: 0
			},
			{
				label: 'Code list',
				components: [
					{
						label: 'Code',
						type: 'textfield',
						layout: {
							row: 'Row_5',
							columns: null
						},
						id: 'Field_codelist_code',
						key: 'code'
					}
				],
				showOutline: true,
				isRepeating: true,
				allowAddRemove: true,
				defaultRepetitions: 1,
				type: 'dynamiclist',
				layout: {
					row: 'Row_6',
					columns: null
				},
				id: 'Field_codelist',
				path: 'codelist',
				disableCollapse: true
			},
			{
				label: 'Numerics',
				components: [
					{
						label: 'Code',
						type: 'textfield',
						layout: {
							row: 'Row_7',
							columns: null
						},
						id: 'Field_numerics_code',
						key: 'code'
					},
					{
						label: 'Value',
						type: 'number',
						layout: {
							row: 'Row_8',
							columns: null
						},
						id: 'Field_numerics_value',
						key: 'value'
					}
				],
				showOutline: true,
				isRepeating: true,
				allowAddRemove: true,
				defaultRepetitions: 1,
				type: 'dynamiclist',
				layout: {
					row: 'Row_9',
					columns: null
				},
				id: 'Field_numerics',
				path: 'numerics'
			}
		],
		type: 'default',
		id: `guideline_${guidelineId}_gather`,
		executionPlatform: 'Camunda Cloud',
		executionPlatformVersion: '8.7.0',
		exporter: {
			name: 'Camunda Modeler',
			version: '5.37.0'
		},
		schemaVersion: 18
	};
};
