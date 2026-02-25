<script lang="ts">
	import { SvelteFlowProvider } from '@xyflow/svelte';
	import DragAndDrop from './DragAndDrop.svelte';
	import Workflow from './Workflow.svelte';
</script>

<SvelteFlowProvider>
	<DragAndDrop>
		<Workflow />
	</DragAndDrop>
</SvelteFlowProvider>
