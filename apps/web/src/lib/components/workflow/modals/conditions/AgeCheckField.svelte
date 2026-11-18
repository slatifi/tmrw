<script lang="ts">
	import { untrack } from 'svelte';

	import { Label } from '$lib/components/ui/label';
	import { Input } from '$lib/components/ui/input';
	import * as Select from '$lib/components/ui/select';

	import type { AgeCheckCondition } from '../../types';

	interface Props {
		condition: AgeCheckCondition;
		onChange: (updated: AgeCheckCondition) => void;
	}

	let { condition, onChange }: Props = $props();

	let age: string = $state(condition.age != null ? String(condition.age) : '');
	let ageMin: string = $state(condition.ageMin != null ? String(condition.ageMin) : '');
	let ageMax: string = $state(condition.ageMax != null ? String(condition.ageMax) : '');

	let operator = $derived(condition.operator);

	$effect(() => {
		const c = condition;
		untrack(() => {
			age = c.age != null ? String(c.age) : '';
			ageMin = c.ageMin != null ? String(c.ageMin) : '';
			ageMax = c.ageMax != null ? String(c.ageMax) : '';
		});
	});

	function handleOperatorChange(value: string) {
		const newOp = value as 'gt' | 'lt' | 'eq' | 'le' | 'ge' | 'between';
		const base: AgeCheckCondition = { type: 'age_check', operator: newOp };
		if (newOp === 'between') {
			base.ageMin = ageMin ? Number(ageMin) : undefined;
			base.ageMax = ageMax ? Number(ageMax) : undefined;
		} else {
			base.age = age ? Number(age) : undefined;
		}
		onChange(base);
	}

	function handleAgeInput(event: Event, type: 'age' | 'ageMin' | 'ageMax') {
		const target = event.target as HTMLInputElement;
		age = target.value;

		switch (type) {
			case 'age':
				onChange({
					type: 'age_check',
					operator: condition.operator,
					age: target.value ? Number(target.value) : undefined
				});
				break;
			case 'ageMin':
				onChange({
					type: 'age_check',
					operator: condition.operator,
					ageMin: target.value ? Number(target.value) : undefined,
					ageMax: ageMax ? Number(ageMax) : undefined
				});
				break;
			case 'ageMax':
				onChange({
					type: 'age_check',
					operator: condition.operator,
					ageMin: ageMin ? Number(ageMin) : undefined,
					ageMax: target.value ? Number(target.value) : undefined
				});
				break;
		}
	}

	const operatorLabels: Record<string, string> = {
		gt: 'Greater than',
		lt: 'Less than',
		eq: 'Equal to',
		le: 'Less than or equal to',
		ge: 'Greater than or equal to',
		between: 'Between'
	};
</script>

<div class="grid gap-3">
	<div class="grid gap-2">
		<Label>Operator</Label>
		<Select.Root type="single" value={operator} onValueChange={handleOperatorChange}>
			<Select.Trigger class="w-full" placeholder="Select operator">
				{operatorLabels[operator] ?? 'Select operator'}
			</Select.Trigger>
			<Select.Content>
				{#each Object.entries(operatorLabels) as [value, label] (value)}
					<Select.Item {value}>{label}</Select.Item>
				{/each}
			</Select.Content>
		</Select.Root>
	</div>

	{#if operator === 'between'}
		<div class="grid grid-cols-2 gap-3">
			<div class="grid gap-2">
				<Label>Min Age</Label>
				<Input
					type="number"
					value={ageMin}
					oninput={(e) => handleAgeInput(e, 'ageMin')}
					placeholder="Min"
					min="0"
					max="120"
					class="w-full text-sm"
				/>
			</div>
			<div class="grid gap-2">
				<Label>Max Age</Label>
				<Input
					type="number"
					value={ageMax}
					oninput={(e) => handleAgeInput(e, 'ageMax')}
					placeholder="Max"
					min="0"
					max="120"
					class="w-full text-sm"
				/>
			</div>
		</div>
	{:else}
		<div class="grid gap-2">
			<Label>Age</Label>
			<Input
				type="number"
				value={age}
				oninput={(e) => handleAgeInput(e, 'age')}
				placeholder="Enter age"
				min="0"
				max="120"
				class="w-full text-sm"
			/>
		</div>
	{/if}
</div>
