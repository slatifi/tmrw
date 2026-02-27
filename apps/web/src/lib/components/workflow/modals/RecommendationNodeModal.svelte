<script lang="ts">
	import * as Dialog from '$lib/components/ui/dialog';
	import { Button } from '$lib/components/ui/button';
	import { Label } from '$lib/components/ui/label';
	import * as Select from '$lib/components/ui/select';
	import { ACTION_TYPES, type ActionType } from '../types';
	import type { RecommendationWithRelations } from '@repo/shared-types';

	interface Props {
		open: boolean;
		isEdit: boolean;
		recommendations: RecommendationWithRelations[];
		snomedDisplayMap: Map<string, string>;
		initialActionType?: ActionType | null;
		initialRecommendationId?: number | null;
		onConfirm: (data: {
			recommendationId: number;
			actionType: ActionType;
			displayName: string;
		}) => void;
		onCancel: () => void;
	}

	let {
		open = $bindable(),
		isEdit,
		recommendations,
		snomedDisplayMap,
		initialActionType = null,
		initialRecommendationId = null,
		onConfirm,
		onCancel
	}: Props = $props();

	let actionType: ActionType | '' = $state(initialActionType ?? '');
	let recommendationId: string = $state(
		initialRecommendationId != null ? String(initialRecommendationId) : ''
	);

	let validation: { actionType?: string; recommendation?: string } = $state({});

	$effect(() => {
		if (open) {
			actionType = initialActionType ?? '';
			recommendationId = initialRecommendationId != null ? String(initialRecommendationId) : '';
			validation = {};
		}
	});

	function recLabel(id: number): string {
		const rec = recommendations.find((r) => r.id === id);
		if (!rec) return '';

		return snomedDisplayMap.get(rec.action) ?? rec.action;
	}

	function handleConfirm() {
		validation = {};

		if (!actionType) {
			validation = { ...validation, actionType: 'Please select an action type' };
		}

		if (!recommendationId) {
			validation = { ...validation, recommendation: 'Please select a recommendation' };
		}

		if (Object.keys(validation).length > 0) {
			return;
		}

		const displayName = recLabel(Number(recommendationId));

		onConfirm({
			recommendationId: Number(recommendationId),
			actionType: actionType as ActionType,
			displayName
		});
	}

	function handleOpenChange(isOpen: boolean) {
		if (!isOpen) {
			onCancel();
		}
	}
</script>

<Dialog.Root bind:open onOpenChange={handleOpenChange}>
	<Dialog.Content class="sm:max-w-lg" onInteractOutside={(e) => e.preventDefault()}>
		<Dialog.Header>
			<Dialog.Title class="text-lg font-medium">
				{isEdit ? 'Edit Recommendation Node' : 'Configure Recommendation Node'}
			</Dialog.Title>
			<Dialog.Description class="text-sm text-muted-foreground">
				{isEdit
					? 'Update the action type and recommendation for this node.'
					: 'Select an action type and recommendation for the new node.'}
			</Dialog.Description>
		</Dialog.Header>

		<form
			class="grid gap-4 py-4"
			onsubmit={(e) => {
				e.preventDefault();
				handleConfirm();
			}}
		>
			<div class="grid gap-2">
				<Label>Action Type</Label>
				<Select.Root type="single" bind:value={actionType}>
					<Select.Trigger class="w-full" placeholder="Select action type">
						{#if actionType}
							{actionType}
						{:else}
							Select action type
						{/if}
					</Select.Trigger>
					<Select.Content>
						{#each ACTION_TYPES as t (t)}
							<Select.Item value={t}>{t}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
				{#if validation.actionType}
					<p class="text-sm text-destructive">{validation.actionType}</p>
				{/if}
			</div>

			<div class="grid gap-2">
				<Label>Recommendation</Label>
				<Select.Root type="single" bind:value={recommendationId}>
					<Select.Trigger class="w-full" placeholder="Select recommendation">
						{#if recommendationId}
							{recLabel(Number(recommendationId))}
						{:else}
							Select recommendation
						{/if}
					</Select.Trigger>
					<Select.Content>
						{#each recommendations as rec (rec.id)}
							<Select.Item value={String(rec.id)}>{recLabel(rec.id)}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
				{#if validation.recommendation}
					<p class="text-sm text-destructive">{validation.recommendation}</p>
				{/if}
			</div>
		</form>

		<Dialog.Footer>
			<Button variant="outline" onclick={onCancel}>Cancel</Button>
			<Button onclick={handleConfirm}>
				{isEdit ? 'Update' : 'Confirm'}
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
