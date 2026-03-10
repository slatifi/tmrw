<script lang="ts">
	import * as Dialog from '$lib/components/ui/dialog';
	import { Button } from '$lib/components/ui/button';
	import { Label } from '$lib/components/ui/label';
	import * as Select from '$lib/components/ui/select';
	import { PlusIcon, TrashIcon } from '@lucide/svelte';

	import CodeCheckField from './conditions/CodeCheckField.svelte';
	import AgeCheckField from './conditions/AgeCheckField.svelte';
	import NumericCheckField from './conditions/NumericCheckField.svelte';

	import {
		CONDITION_TYPES,
		CONDITION_TYPE_LABELS,
		createEmptyCondition,
		type Condition,
		type ConditionType,
		type EdgeConstraint,
		type GroupOperator
	} from '../types';
	import { constraintToLabel } from '@repo/shared-types';

	interface Props {
		open: boolean;
		initialConstraint?: EdgeConstraint | null;
		hasOtherEdges: boolean;
		hasExistingDefault: boolean;
		onConfirm: (constraint: EdgeConstraint, label: string) => void;
		onCancel: () => void;
	}

	let {
		open = $bindable(),
		hasOtherEdges,
		hasExistingDefault,
		initialConstraint = null,
		onConfirm,
		onCancel
	}: Props = $props();

	let conditions: Condition[] = $state(
		initialConstraint?.conditionGroup?.conditions?.length
			? JSON.parse(JSON.stringify(initialConstraint.conditionGroup.conditions))
			: [createEmptyCondition('code_check')]
	);

	let isDefault = $state(initialConstraint?.isDefault ?? false);
	let operator: GroupOperator = $state(initialConstraint?.conditionGroup?.operator ?? 'AND');
	let validation: string | null = $state(null);

	const canBeDefault = $derived(
		hasOtherEdges && (!hasExistingDefault || (initialConstraint?.isDefault ?? false))
	);

	$effect(() => {
		if (open) {
			isDefault = initialConstraint?.isDefault ?? false;
			operator = initialConstraint?.conditionGroup?.operator ?? 'AND';
			conditions = initialConstraint?.conditionGroup?.conditions?.length
				? JSON.parse(JSON.stringify(initialConstraint.conditionGroup.conditions))
				: [createEmptyCondition('code_check')];
			validation = null;
		}
	});

	function addCondition() {
		conditions = [...conditions, createEmptyCondition('code_check')];
	}

	function removeCondition(index: number) {
		conditions = conditions.filter((_, i) => i !== index);
	}

	function updateCondition(index: number, updated: Condition) {
		conditions = conditions.map((c, i) => (i === index ? updated : c));
	}

	function changeConditionType(index: number, newType: ConditionType) {
		conditions = conditions.map((c, i) => (i === index ? createEmptyCondition(newType) : c));
	}

	function validateConditions(): boolean {
		if (isDefault) return true;

		for (let i = 0; i < conditions.length; i++) {
			const c = conditions[i];
			if (c.type === 'code_check') {
				if (!c.snomedCode) {
					validation = `Condition ${i + 1}: Please select a SNOMED code.`;
					return false;
				}
			} else if (c.type === 'age_check') {
				if (c.operator === 'between') {
					if (c.ageMin == null || c.ageMax == null) {
						validation = `Condition ${i + 1}: Both min and max age are required.`;
						return false;
					}
					if (c.ageMin >= c.ageMax) {
						validation = `Condition ${i + 1}: Min age must be less than max age.`;
						return false;
					}
				} else {
					if (c.age == null) {
						validation = `Condition ${i + 1}: Age is required.`;
						return false;
					}
				}
			} else if (c.type === 'numeric_check') {
				if (!c.snomedCode) {
					validation = `Condition ${i + 1}: Please select a SNOMED code.`;
					return false;
				}
				if (c.value == null) {
					validation = `Condition ${i + 1}: A comparison value is required.`;
					return false;
				}
			}
		}

		return true;
	}

	function handleConfirm() {
		validation = null;

		if (!validateConditions()) return;

		const constraint: EdgeConstraint = isDefault
			? { isDefault: true }
			: {
					isDefault: false,
					conditionGroup: { operator, conditions: $state.snapshot(conditions) }
				};

		onConfirm(constraint, constraintToLabel(constraint));
	}

	function handleOpenChange(isOpen: boolean) {
		if (!isOpen) {
			onCancel();
		}
	}
</script>

<Dialog.Root bind:open onOpenChange={handleOpenChange}>
	<Dialog.Content
		class="max-h-[80vh] overflow-y-auto sm:max-w-xl"
		onInteractOutside={(e) => e.preventDefault()}
	>
		<Dialog.Header>
			<Dialog.Title class="text-lg font-medium">
				{initialConstraint ? 'Edit Edge Constraint' : 'Configure Edge Constraint'}
			</Dialog.Title>
			<Dialog.Description class="text-sm text-muted-foreground">
				Define the conditions that must be met for this path to be followed.
			</Dialog.Description>
		</Dialog.Header>

		{#if validation}
			<div class="rounded-md bg-destructive/10 p-4 text-sm text-destructive">{validation}</div>
		{/if}

		<div class="grid gap-4 py-4">
			{#if canBeDefault}
				<div class="flex items-center gap-3 rounded-md border p-3">
					<input
						type="checkbox"
						id="default-path"
						bind:checked={isDefault}
						class="h-4 w-4 rounded border-gray-300"
					/>
					<div>
						<Label for="default-path" class="cursor-pointer font-medium">Default path</Label>
						<p class="text-xs text-muted-foreground">
							This path is followed when no other outgoing edge's conditions are met.
						</p>
					</div>
				</div>
			{/if}

			{#if !isDefault}
				{#if conditions.length > 1}
					<div class="grid gap-2">
						<Label>Combine conditions with</Label>
						<Select.Root type="single" bind:value={operator}>
							<Select.Trigger class="w-40" placeholder="Operator">
								{operator}
							</Select.Trigger>
							<Select.Content>
								<Select.Item value="AND">AND</Select.Item>
								<Select.Item value="OR">OR</Select.Item>
							</Select.Content>
						</Select.Root>
					</div>
				{/if}

				{#each conditions as condition, i (i)}
					<div class="rounded-md border p-4">
						<div class="mb-3 flex items-center justify-between">
							<span class="text-sm font-medium">Condition {i + 1}</span>
							<div class="flex items-center gap-2">
								<Select.Root
									type="single"
									value={condition.type}
									onValueChange={(val) => changeConditionType(i, val as ConditionType)}
								>
									<Select.Trigger class="h-8 w-32 text-xs" placeholder="Type">
										{CONDITION_TYPE_LABELS[condition.type]}
									</Select.Trigger>
									<Select.Content>
										{#each CONDITION_TYPES as t (t)}
											<Select.Item value={t}>{CONDITION_TYPE_LABELS[t]}</Select.Item>
										{/each}
									</Select.Content>
								</Select.Root>
								{#if conditions.length > 1}
									<Button
										variant="ghost"
										size="icon"
										class="h-8 w-8 text-muted-foreground hover:text-destructive"
										onclick={() => removeCondition(i)}
									>
										<TrashIcon class="h-4 w-4" />
									</Button>
								{/if}
							</div>
						</div>

						{#if condition.type === 'code_check'}
							<CodeCheckField {condition} onChange={(updated) => updateCondition(i, updated)} />
						{:else if condition.type === 'age_check'}
							<AgeCheckField {condition} onChange={(updated) => updateCondition(i, updated)} />
						{:else if condition.type === 'numeric_check'}
							<NumericCheckField {condition} onChange={(updated) => updateCondition(i, updated)} />
						{/if}
					</div>

					{#if i < conditions.length - 1}
						<div class="flex justify-center">
							<span class="rounded bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
								{operator}
							</span>
						</div>
					{/if}
				{/each}

				<Button variant="outline" size="sm" class="w-fit" onclick={addCondition}>
					<PlusIcon class="mr-1 h-4 w-4" />
					Add condition
				</Button>
			{:else}
				<p class="text-sm text-muted-foreground">
					This edge will be the default path. No conditions are needed.
				</p>
			{/if}
		</div>

		<Dialog.Footer>
			<Button variant="outline" onclick={onCancel}>Cancel</Button>
			<Button onclick={handleConfirm}>
				{initialConstraint ? 'Update' : 'Confirm'}
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
