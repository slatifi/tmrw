<script lang="ts">
	import type { PageProps } from './$types';
	import { goto } from '$app/navigation';

	import { Root as Tabs, Trigger, List } from '$lib/components/ui/tabs';
	import * as Card from '$lib/components/ui/card';
	import GuidelineRecommendation from '$lib/components/guideline/GuidelineRecommendation.svelte';
	import SelectGuideline from '$lib/components/guideline/SelectGuideline.svelte';
	import Button from '$lib/components/ui/button/button.svelte';
	import { CopyPlusIcon } from '@lucide/svelte';
	import { fetchWithCredentials } from '$lib/utils';
	import { SvelteFlowProvider } from '@xyflow/svelte';
	import WorkflowViewer from '$lib/components/workflow/WorkflowViewer.svelte';
	import WorkflowToolbar from '$lib/components/workflow/WorkflowToolbar.svelte';

	const { data }: PageProps = $props();

	type Mode = 'recommendation' | 'workflow';

	let selectedGuideline = $state(-1);
	let selectRef = $state<HTMLDivElement | null>(null);
	let mode: Mode = $state('recommendation');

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
			goto(`/viewer/${selectedGuideline}`);
		}
	});

	const leftColumnRecs = $derived.by(() => {
		return data?.guideline?.recommendations.filter((_, i) => i % 2 === 0) || [];
	});
	const rightColumnRecs = $derived.by(() => {
		return data?.guideline?.recommendations.filter((_, i) => i % 2 === 1) || [];
	});

	async function handleCopy() {
		if (!data?.guideline) return;
		try {
			const res = await fetchWithCredentials(`/api/guideline/${data.guideline.id}/copy`, {
				method: 'POST'
			});
			if (res.ok) {
				const newGuideline = await res.json();
				goto(`/builder/${newGuideline.id}`);
			} else {
				console.error('Failed to copy guideline');
			}
		} catch (error) {
			console.error('Error copying guideline:', error);
		}
	}
</script>

<div
	class="relative h-full bg-white bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] [background-size:20px_20px]"
>
	<div class="absolute top-4 left-4 z-10">
		<SelectGuideline
			guidelines={data?.guidelines}
			bind:selectedGuidelines={selectedGuideline}
			single={true}
			title="Guideline"
			bind:ref={selectRef}
			description="Please select a guideline to continue"
		/>
	</div>
	{#key data.guideline}
		{#if data.guideline}
			<div style:margin-left={selectRef?.clientWidth + 'px'} class="flex justify-center p-4">
				<Tabs bind:value={mode}>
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
						<WorkflowToolbar guidelineId={data.guideline.id} editing={false} />
					</div>

					<div
						style:margin-top={`calc(${selectRef?.clientHeight}px - var(--spacing)*30)`}
						class="h-full max-h-[calc(100vh-var(--spacing)*53)] overflow-y-auto pt-4"
					>
						<WorkflowViewer initialWorkflow={data.workflow || null} />
					</div>
				</SvelteFlowProvider>
			{:else}
				<div class="absolute bottom-4 left-4 z-10">
					<Card.Root style={`width:${selectRef?.clientWidth}px`} class="gap-3">
						<Card.Header class="flex flex-col items-center justify-center overflow-hidden">
							<Card.Title class="text-center text-base font-medium text-secondary-foreground">
								{#if data?.guideline?.userId === data?.user.id}
									You are the owner of this guideline
								{:else}
									Want to edit this guideline?
								{/if}
							</Card.Title>
							<Card.Description class="ml-2 text-muted-foreground">
								{#if data?.guideline?.userId === data?.user.id}
									Edit it in the builder
								{:else}
									Make a copy
								{/if}
							</Card.Description>
						</Card.Header>
						<Card.Content
							class="flex flex-col gap-4 pt-0 text-center text-sm text-wrap text-secondary-foreground"
						>
							{#if data?.guideline?.userId === data?.user.id}
								<Button
									variant="outline"
									size="sm"
									onclick={() => goto(`/builder/${data.guideline?.id}`)}>Go to Builder</Button
								>
							{:else}
								<Button variant="outline" size="sm" onclick={handleCopy}
									><CopyPlusIcon /> Duplicate and Modify</Button
								>
							{/if}
						</Card.Content>
					</Card.Root>
				</div>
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
										isLeftColumn: true,
										svelteFlow: false,
										editable: false
									}}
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
										isLeftColumn: false,
										editable: false,
										svelteFlow: false
									}}
								/>
							{/each}
						</div>
					</div>
				</div>
			{/if}
		{/if}
	{/key}
</div>
