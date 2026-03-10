<script lang="ts">
	import {
		useSvelteFlow,
		getNodesBounds,
		getViewportForBounds,
		type Node,
		type Edge
	} from '@xyflow/svelte';
	import { toPng } from 'html-to-image';
	import dagre from '@dagrejs/dagre';
	import { Button } from '$lib/components/ui/button';
	import {
		LayoutDashboardIcon,
		ImageIcon,
		CircleCheckBigIcon,
		SaveIcon,
		SquareArrowOutUpRight
	} from '@lucide/svelte';
	import { messageStore } from '$lib/stores/MessageStore.svelte';
	import { serialise } from './serialise';
	import { fetchWithCredentials } from '$lib/utils';
	import { invalidate } from '$app/navigation';

	interface Props {
		guidelineId: number;
		isDirty?: boolean;
		onSaved?: () => void;
		editing?: boolean;
	}

	let { guidelineId, isDirty = false, onSaved, editing = true }: Props = $props();

	let isSaving = $state(false);

	const { getNodes, getEdges, updateNode, updateNodeData, fitView } = useSvelteFlow();

	function validate(succeedQuietly: boolean = false): boolean {
		const nodes = getNodes();
		const edges = getEdges();

		for (const node of nodes) {
			if (node.data?.validationError) {
				updateNodeData(node.id, { validationError: null });
			}
		}

		let errorCount = 0;

		for (const node of nodes) {
			const outgoing = edges.filter((e: Edge) => e.source === node.id);
			const incoming = edges.filter((e: Edge) => e.target === node.id);
			const errors: string[] = [];

			if (node.type !== 'start' && incoming.length === 0) {
				errors.push('Node must have at least 1 incoming edge');
			}

			if (node.type === 'decision' && outgoing.length === 0) {
				errors.push('Decision node must have at least 1 outgoing edge');
			}

			if (node.type === 'choice' && outgoing.length === 0) {
				errors.push('Choice node must have at least 1 outgoing edge');
			}

			if (node.type === 'choice') {
				for (const edge of outgoing) {
					const targetNode = nodes.find((n: Node) => n.id === edge.target);
					if (targetNode && targetNode.type !== 'recommendation') {
						errors.push('Choice node children must be recommendation nodes');
						break;
					}
				}
			}

			if (errors.length > 0) {
				updateNodeData(node.id, { validationError: errors.join('; ') });
				errorCount++;
			}
		}

		if (errorCount > 0) {
			messageStore.addMessage(
				'error',
				`Validation failed: ${errorCount} node${errorCount > 1 ? 's have' : ' has'} errors.`
			);
			return false;
		}

		if (!succeedQuietly) {
			messageStore.addMessage('success', 'Workflow validation passed.');
		}
		return true;
	}

	function autoLayout(succeedQuietly: boolean = false) {
		const nodes = getNodes();
		const edges = getEdges();

		if (nodes.length === 0) return;

		const g = new dagre.graphlib.Graph();
		g.setDefaultEdgeLabel(() => ({}));
		g.setGraph({ rankdir: 'LR', nodesep: 70, ranksep: 100 });

		for (const node of nodes) {
			const width = node.type === 'recommendation' ? 90 : 60;
			const height = node.type === 'recommendation' ? 70 : 50;
			g.setNode(node.id, { width, height });
		}

		for (const edge of edges) {
			const label = edge.label as string | undefined;
			const edgeConfig: Record<string, unknown> = {};
			if (label) {
				// for future Saif, this took a lot of fiddling - don't touch!
				edgeConfig.width = Math.min(label.length * 7, 160);
				edgeConfig.height = label.length > 22 ? 40 : 20;
			}
			g.setEdge(edge.source, edge.target, edgeConfig);
		}

		dagre.layout(g);

		for (const node of nodes) {
			const dagreNode = g.node(node.id);
			if (dagreNode) {
				const width = node.type === 'recommendation' ? 110 : 72;
				const height = node.type === 'recommendation' ? 80 : 72;
				updateNode(node.id, {
					position: {
						x: dagreNode.x - width / 2,
						y: dagreNode.y - height / 2
					}
				});
			}
		}

		// Wait for positions to update, then fit view
		requestAnimationFrame(() => {
			fitView({ duration: 300 });
		});

		if (!succeedQuietly) {
			messageStore.addMessage('info', 'Auto-layout applied.');
		}
	}

	async function saveWorkflow(succeedQuietly: boolean = false) {
		if (isSaving) return;
		const isValid = validate(true);
		if (!isValid) return;

		autoLayout(true);

		isSaving = true;
		try {
			const nodes = getNodes();
			const edges = getEdges();
			const payload = serialise(nodes, edges);

			const res = await fetchWithCredentials(`/api/guideline/workflow/${guidelineId}`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(payload)
			});

			if (res.ok) {
				if (!succeedQuietly) {
					messageStore.addMessage('success', 'Workflow saved successfully.');
				}
				onSaved?.();
				await invalidate('/api/guideline/workflow/' + guidelineId);
			} else {
				const error = await res.json().catch((e) => console.error(e));
				messageStore.addMessage(
					'error',
					`Failed to save workflow: ${error?.message || res.statusText}`
				);
			}
		} catch {
			messageStore.addMessage('error', 'Failed to save workflow.');
		} finally {
			isSaving = false;
		}
	}

	const PNG_PADDING = 40;

	function saveToPng() {
		const nodes = getNodes();
		if (nodes.length === 0) {
			messageStore.addMessage('info', 'No nodes to export.');
			return;
		}

		const nodesBounds = getNodesBounds(nodes);

		const canvasWidth = Math.ceil(nodesBounds.width + PNG_PADDING * 2);
		const canvasHeight = Math.ceil(nodesBounds.height + PNG_PADDING * 2);

		const viewport = getViewportForBounds(
			nodesBounds,
			canvasWidth,
			canvasHeight,
			0.5,
			2.0,
			PNG_PADDING / Math.max(canvasWidth, canvasHeight)
		);

		const viewportDomNode = document.querySelector<HTMLElement>('.svelte-flow__viewport');
		if (!viewportDomNode || !viewport) {
			messageStore.addMessage('error', 'Could not capture workflow viewport.');
			return;
		}

		toPng(viewportDomNode, {
			backgroundColor: '#ffffff',
			width: canvasWidth,
			height: canvasHeight,
			pixelRatio: 2,
			style: {
				width: `${canvasWidth}px`,
				height: `${canvasHeight}px`,
				transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`
			}
		})
			.then((dataUrl) => {
				const link = document.createElement('a');
				link.download = 'workflow.png';
				link.href = dataUrl;
				link.click();
				messageStore.addMessage('success', 'Workflow exported as PNG.');
			})
			.catch(() => {
				messageStore.addMessage('error', 'Failed to export workflow as PNG.');
			});
	}

	async function exportWorkflow() {
		if (isDirty && editing) saveWorkflow(true);

		let name = '';
		const file = await fetchWithCredentials(`/api/guideline/workflow/${guidelineId}/bpmn`, {
			method: 'GET'
		}).then((res) => {
			name =
				res.headers.get('content-disposition')?.match(/filename="(.+)"/)?.[1] ||
				`guideline_${guidelineId}.zip`;
			return res.blob();
		});

		const link = document.createElement('a');
		link.download = name;
		link.href = URL.createObjectURL(file);
		link.click();
	}
</script>

<div class="flex flex-col items-center gap-2">
	{#if editing}
		<div class="flex items-center gap-2">
			<Button variant="outline" size="sm" onclick={() => validate()}>
				<CircleCheckBigIcon class="mr-1.5 h-4 w-4" />
				Validate
			</Button>
			<Button variant="outline" size="sm" onclick={() => autoLayout()}>
				<LayoutDashboardIcon class="mr-1.5 h-4 w-4" />
				Auto-layout
			</Button>
			<Button
				variant="outline"
				size="sm"
				onclick={() => saveWorkflow()}
				disabled={!isDirty || isSaving}
			>
				<SaveIcon class="mr-1.5 h-4 w-4" />
				{isSaving ? 'Saving...' : 'Save'}
			</Button>
		</div>
	{/if}
	<div class="flex items-center gap-2">
		<Button variant="outline" size="sm" onclick={saveToPng}>
			<ImageIcon class="mr-1.5 h-4 w-4" />
			Save to PNG
		</Button>
		<Button variant="outline" size="sm" onclick={exportWorkflow} disabled={isSaving}>
			<SquareArrowOutUpRight class="mr-1.5 h-4 w-4" />
			Export BPMN
		</Button>
	</div>
</div>
