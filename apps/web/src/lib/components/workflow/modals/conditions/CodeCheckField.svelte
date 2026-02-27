<script lang="ts">
	import { Label } from '$lib/components/ui/label';
	import * as Select from '$lib/components/ui/select';
	import SnomedSelect from '$lib/components/guideline/SnomedSelect.svelte';
	import type { CodeCheckCondition } from '../../types';
	import { untrack } from 'svelte';

	interface Props {
		condition: CodeCheckCondition;
		onChange: (updated: CodeCheckCondition) => void;
	}

	let { condition, onChange }: Props = $props();

	let snomedCode = $state(condition.snomedCode);
	let snomedDisplay = $state(condition.snomedDisplay);

	let has = $derived(condition.has ? 'has' : 'doesnt_have');

	$effect(() => {
		const c = condition;
		untrack(() => {
			snomedCode = c.snomedCode;
			snomedDisplay = c.snomedDisplay;
		});
	});

	function handleHasChange(value: string) {
		onChange({
			...condition,
			has: value === 'has'
		});
	}

	function handleSnomedSelect(code: string, display: string) {
		onChange({
			...condition,
			snomedCode: code,
			snomedDisplay: display
		});
	}
</script>

<div class="grid gap-3">
	<div class="grid gap-2">
		<Label>Operator</Label>
		<Select.Root type="single" value={has} onValueChange={handleHasChange}>
			<Select.Trigger class="w-full" placeholder="Select operator">
				{has === 'has' ? 'Has' : "Doesn't have"}
			</Select.Trigger>
			<Select.Content>
				<Select.Item value="has">Has</Select.Item>
				<Select.Item value="doesnt_have">Doesn't have</Select.Item>
			</Select.Content>
		</Select.Root>
	</div>

	<div class="grid gap-2">
		<Label>SNOMED Code</Label>
		<SnomedSelect
			bind:value={snomedCode}
			bind:displayValue={snomedDisplay}
			onSelect={handleSnomedSelect}
			placeholder="Search for a SNOMED code"
			class="w-full text-sm"
		/>
	</div>
</div>
