<script lang="ts">
	import * as Dialog from '$lib/components/ui/dialog';
	import { LoaderCircleIcon } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import { Label } from '$lib/components/ui/label';
	import SnomedSelect from './SnomedSelect.svelte';
	import { invalidate } from '$app/navigation';
	import { fetchWithCredentials } from '$lib/utils';

	interface Props {
		open: boolean;
		guidelineId?: number;
		currentCode?: string | null;
		currentDisplay?: string;
	}

	let {
		open = $bindable(false),
		guidelineId,
		currentCode = null,
		currentDisplay = ''
	}: Props = $props();

	let snomedCode = $state('');
	let displayValue = $state('');
	let loading = $state(false);
	let validation: { snomedCode?: string } = $state({});
	let error: string | null = $state(null);

	$effect(() => {
		if (open) {
			snomedCode = currentCode ?? '';
			displayValue = currentDisplay;
			validation = {};
			error = null;
		}
	});

	async function updateSnomedCode(codeToSet: string | null) {
		if (!guidelineId) return;

		loading = true;
		validation = {};
		error = null;

		try {
			const res = await fetchWithCredentials(`/api/guideline/${guidelineId}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ snomedCode: codeToSet })
			});

			const data = await res.json();

			if (!res.ok || res.status === 400) {
				error = data.message || data.error || 'Failed to update SNOMED code. Please try again.';
				return;
			}

			invalidate('app:guideline');
			invalidate('app:guidelines');
			open = false;
		} catch (err) {
			error = 'An unexpected error occurred. Please try again.';
			console.error(err);
		} finally {
			loading = false;
		}
	}

	async function handleSubmit() {
		if (!snomedCode.trim()) {
			validation = { snomedCode: 'Please select a SNOMED code' };
			return;
		}
		await updateSnomedCode(snomedCode.trim());
	}

	async function handleClear() {
		await updateSnomedCode(null);
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title class="text-lg leading-none font-medium">
				{currentCode ? 'Update SNOMED Code' : 'Set SNOMED Code'}
			</Dialog.Title>
		</Dialog.Header>
		{#if error}
			<div class="mb-4 rounded-md bg-destructive/10 p-4 text-sm text-destructive">{error}</div>
		{/if}
		<form class="grid gap-4 py-4">
			<div class="grid gap-2">
				<Label for="snomedCode">SNOMED Code</Label>
				<SnomedSelect
					bind:value={snomedCode}
					bind:displayValue
					placeholder={currentDisplay || currentCode || 'Select a SNOMED code'}
					class="w-full text-sm"
					disabled={loading}
				/>
				{#if validation.snomedCode}
					<p class="text-sm text-destructive">{validation.snomedCode}</p>
				{/if}
			</div>
		</form>
		<Dialog.Footer>
			{#if currentCode}
				<Button variant="destructive" class="mr-auto" disabled={loading} onclick={handleClear}>
					Remove
				</Button>
			{/if}
			<Button variant="outline" disabled={loading} onclick={() => (open = false)}>Cancel</Button>
			<Button disabled={loading} onclick={handleSubmit}>
				{#if loading}
					<LoaderCircleIcon class="mr-2 h-4 w-4 animate-spin" />
				{/if}
				Save
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
