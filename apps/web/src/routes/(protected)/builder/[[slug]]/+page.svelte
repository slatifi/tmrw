<script lang="ts">
	import { goto } from '$app/navigation';
	import type { PageProps } from './$types';

	import { Root as Tabs, Trigger, List } from '$lib/components/ui/tabs';
	import SelectOrCreateGuideline from '$lib/components/guideline/SelectOrCreateGuideline.svelte';
	import GuidelineToolbar from '$lib/components/guideline/GuidelineToolbar.svelte';
	import GuidelineRecommendation from '$lib/components/guideline/GuidelineRecommendation.svelte';

	import { SvelteFlowProvider } from '@xyflow/svelte';
	import WorkflowEditor from '$lib/components/workflow/WorkflowEditor.svelte';
	import DragAndDrop from '$lib/components/workflow/DragAndDrop.svelte';
	import WorkflowToolbar from '$lib/components/workflow/WorkflowToolbar.svelte';
	import MessageManager from '$lib/components/messages/MessageManager.svelte';

	const { data }: PageProps = $props();

	type Mode = 'recommendation' | 'workflow';

	let selectedGuideline = $state(-1);
	let selectedRecommendation = $state<number | null>(null);

	let mode: Mode = $state('recommendation');
	let workflowIsDirty = $state(false);

	function onTabChange(newMode: string) {
		if (mode === 'workflow' && newMode !== 'workflow' && workflowIsDirty) {
			const confirmed = window.confirm(
				'You have unsaved workflow changes. Are you sure you want to switch tabs? Your changes will be lost.'
			);
			if (!confirmed) return;
			workflowIsDirty = false;
		}
		mode = newMode as Mode;
	}

	let recommendation = $derived.by(() => {
		return data?.guideline?.recommendations.find((r) => r.id === selectedRecommendation) || null;
	});

	$effect(() => {
		// If no guideline is selected, but there is one in the data, select it
		if (selectedGuideline < 0 && data.guideline) {
			selectedGuideline = data.guideline.id;
		}
	});

	$effect(() => {
		// If a guideline is selected, but it's different from the current one, navigate to it
		if (
			selectedGuideline > 0 &&
			data.guideline?.id !== selectedGuideline &&
			data?.guidelines?.some((g) => g.id === selectedGuideline)
		) {
			selectedRecommendation = null;
			goto(`/builder/${selectedGuideline}`);
		}
	});

	let selectRef: HTMLDivElement | null = $state(null);

	const leftColumnRecs = $derived.by(() => {
		return data?.guideline?.recommendations.filter((_, i) => i % 2 === 0) || [];
	});
	const rightColumnRecs = $derived.by(() => {
		return data?.guideline?.recommendations.filter((_, i) => i % 2 === 1) || [];
	});
	const recsInWorkflow = $derived.by(() => {
		return data?.workflow?.nodes
			.filter((n) => n.type === 'recommendation')
			.map((n) => n.data.recommendationId) as number[];
	});
</script>

<div
	class="relative h-full bg-white bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] [background-size:20px_20px]"
>
	<SelectOrCreateGuideline
		bind:selectedGuideline
		guidelines={data?.guidelines}
		bind:ref={selectRef}
	/>
	<MessageManager />

	{#key data.guideline}
		{#if data.guideline}
			<div style:margin-left={selectRef?.clientWidth + 'px'} class="flex justify-center p-4">
				<Tabs value={mode} onValueChange={onTabChange}>
					<List class="inline-flex rounded-md border bg-white shadow">
						<Trigger
							value="recommendation"
							class="px-3 text-sm font-medium hover:bg-gray-50 data-[state=active]:bg-gray-100"
						>
							Recommendations
						</Trigger>
						<Trigger
							value="workflow"
							class="px-3 text-sm font-medium hover:bg-gray-50 data-[state=active]:bg-gray-100"
						>
							Workflow
						</Trigger>
					</List>
				</Tabs>
			</div>

			{#if mode === 'workflow'}
				<SvelteFlowProvider>
					<div style:margin-left={selectRef?.clientWidth + 'px'} class="flex justify-center px-4">
						<WorkflowToolbar
							guidelineId={data.guideline.id}
							isDirty={workflowIsDirty}
							onSaved={() => {
								workflowIsDirty = false;
							}}
						/>
					</div>

					<div
						style:margin-top={`calc(${selectRef?.clientHeight}px - var(--spacing)*30)`}
						class="h-full max-h-[calc(100vh-var(--spacing)*53)] overflow-y-auto pt-4"
					>
						<DragAndDrop>
							<WorkflowEditor
								recommendations={data.guideline.recommendations}
								snomedDisplayMap={data.snomedDisplayMap}
								initialWorkflow={data.workflow || null}
								bind:isDirty={workflowIsDirty}
							/>
						</DragAndDrop>
					</div>
				</SvelteFlowProvider>
			{:else}
				<GuidelineToolbar
					guideline={data.guideline}
					bind:selectedGuideline
					bind:recommendationId={selectedRecommendation}
					{recommendation}
					snomedDisplayMap={data.snomedDisplayMap}
					{recsInWorkflow}
				/>
				<div
					style:margin-left={selectRef?.clientWidth + 'px'}
					class="h-full max-h-[calc(100vh-var(--spacing)*33)] overflow-y-auto p-4 pl-6"
				>
					<div class="grid max-w-6xl grid-cols-2 gap-20">
						<!-- Left Column -->
						<div class="ml-auto w-fit">
							{#each leftColumnRecs as rec, i (rec.id)}
								<GuidelineRecommendation
									data={{
										snomedDisplayMap: data.snomedDisplayMap,
										recommendation: rec,
										i: 2 * i,
										isLeftColumn: true
									}}
									bind:selected={selectedRecommendation}
								/>
							{/each}
						</div>

						<!-- Right Column -->
						<div class="mr-auto w-fit">
							{#each rightColumnRecs as rec, i (rec.id)}
								<GuidelineRecommendation
									data={{
										snomedDisplayMap: data.snomedDisplayMap,
										recommendation: rec,
										i: 2 * i + 1,
										isLeftColumn: false
									}}
									bind:selected={selectedRecommendation}
								/>
							{/each}
						</div>
					</div>
				</div>
			{/if}
		{/if}
	{/key}
</div>

<style>
	:global(.djs-parent svg) {
		outline: none !important;
		border: none !important;
	}

	:global(.bjs-powered-by) {
		display: none !important;
	}
</style>
