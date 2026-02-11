<script lang="ts">
	import { goto } from '$app/navigation';
	import type { PageProps } from './$types';

	import { Root as Tabs, Trigger, List } from '$lib/components/ui/tabs';
	import BpmnModeler from 'bpmn-js/lib/Modeler';

	import SelectOrCreateGuideline from '$lib/components/guideline/SelectOrCreateGuideline.svelte';
	import GuidelineToolbar from '$lib/components/guideline/GuidelineToolbar.svelte';
	import GuidelineRecommendation from '$lib/components/guideline/GuidelineRecommendation.svelte';

	import 'bpmn-js/dist/assets/diagram-js.css';
	import 'bpmn-js/dist/assets/bpmn-font/css/bpmn.css';

	const { data }: PageProps = $props();

	let selectedGuideline = $state(-1);
	let selectedRecommendation = $state<number | null>(null);
	let mode = $state<'recommendation' | 'workflow'>('recommendation');

	let modeller: HTMLDivElement | null = $state(null);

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

	async function openDiagram(xml: string, container: HTMLDivElement, modeler: BpmnModeler) {
		try {
			await modeler.importXML(xml);

			container.classList.remove('with-error');
			container.classList.add('with-diagram');
		} catch (err) {
			container.classList.remove('with-diagram');
			container.classList.add('with-error');

			console.error(err);
		}
	}

	function registerFileDrop(container: HTMLDivElement, callback: (xml: string) => void) {
		function handleFileSelect(e: DragEvent) {
			e.stopPropagation();
			e.preventDefault();

			var files = e.dataTransfer?.files || [];

			if (files.length === 0) {
				return;
			}

			var file = files[0];

			var reader = new FileReader();

			reader.onload = function (e) {
				var xml = e.target?.result;

				callback(xml as string);
			};

			reader.readAsText(file);
		}

		function handleDragOver(e: DragEvent) {
			e.stopPropagation();
			e.preventDefault();

			if (e.dataTransfer) {
				e.dataTransfer.dropEffect = 'copy'; // Explicitly show this is a copy.
			}
		}

		container.addEventListener('dragover', handleDragOver, false);
		container.addEventListener('drop', handleFileSelect, false);
	}

	$effect(() => {
		if (mode === 'workflow' && modeller && data?.guideline) {
			const bpmn = new BpmnModeler({
				container: modeller,
				height: '100%',
				width: '100%'
			});
			registerFileDrop(modeller, (xml) =>
				openDiagram(xml as string, modeller as HTMLDivElement, bpmn)
			);
		}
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
		<div
			style:margin-left={selectRef?.clientWidth + 'px'}
			class="h-full max-h-[90vh] overflow-y-auto p-4 pl-6"
		>
			<div bind:this={modeller} class="canvas h-full w-full"></div>
		</div>
	{:else}
		<GuidelineToolbar
			guideline={data.guideline}
			bind:selectedGuideline
			bind:recommendationId={selectedRecommendation}
			{recommendation}
			snomedDisplayMap={data.snomedDisplayMap}
		/>
		{#key data.guideline}
			{#if data.guideline}
				<div
					style:margin-left={selectRef?.clientWidth + 'px'}
					class="h-full max-h-[90vh] overflow-y-auto p-4 pl-6"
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
		{/key}
	{/if}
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
