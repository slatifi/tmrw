<script lang="ts">
	import { untrack } from 'svelte';

	import { Label } from '$lib/components/ui/label';
	import { Input } from '$lib/components/ui/input';
	import * as Select from '$lib/components/ui/select';
	import SnomedSelect from '$lib/components/guideline/SnomedSelect.svelte';

	import type { NumericCheckCondition } from '../../types';

	interface Props {
		condition: NumericCheckCondition;
		onChange: (updated: NumericCheckCondition) => void;
	}

	let { condition, onChange }: Props = $props();

	let snomedCode = $state(condition.snomedCode);
	let snomedDisplay = $state(condition.snomedDisplay);
	let value: string = $state(condition.value != null ? String(condition.value) : '');

	let operator = $derived(condition.operator);

	$effect(() => {
		const c = condition;
		untrack(() => {
			snomedCode = c.snomedCode;
			snomedDisplay = c.snomedDisplay;
			value = c.value != null ? String(c.value) : '';
		});
	});

	function handleOperatorChange(newOp: string) {
		onChange({
			...condition,
			operator: newOp as 'gt' | 'lt' | 'eq' | 'ge' | 'le'
		});
	}

	function handleSnomedSelect(code: string, display: string) {
		onChange({
			...condition,
			snomedCode: code,
			snomedDisplay: display
		});
	}

	function handleValueInput(event: Event) {
		const target = event.target as HTMLInputElement;
		value = target.value;
		onChange({
			...condition,
			value: target.value ? Number(target.value) : undefined
		});
	}

	const operatorLabels: Record<string, string> = {
		gt: 'Greater than',
		lt: 'Less than',
		eq: 'Equal to',
		ge: 'Greater than or equal to',
		le: 'Less than or equal to'
	};
</script>

<div class="grid gap-3">
	<div class="grid gap-2">
		<Label>SNOMED Code</Label>
		<SnomedSelect
			rootCode="363787002"
			bind:value={snomedCode}
			bind:displayValue={snomedDisplay}
			onSelect={handleSnomedSelect}
			placeholder="Search for an observable entity"
			class="w-full text-sm"
		/>
	</div>

	<div class="grid gap-2">
		<Label>Operator</Label>
		<Select.Root type="single" value={operator} onValueChange={handleOperatorChange}>
			<Select.Trigger class="w-full" placeholder="Select operator">
				{operatorLabels[operator] ?? 'Select operator'}
			</Select.Trigger>
			<Select.Content>
				{#each Object.entries(operatorLabels) as [val, label] (val)}
					<Select.Item value={val}>{label}</Select.Item>
				{/each}
			</Select.Content>
		</Select.Root>
	</div>

	<div class="grid gap-2">
		<Label>Value</Label>
		<Input
			type="number"
			{value}
			oninput={handleValueInput}
			placeholder="Enter value"
			class="w-full text-sm"
		/>
	</div>
</div>
