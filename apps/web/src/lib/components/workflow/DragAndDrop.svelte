<script module>
	import { getContext } from 'svelte';

	export const useDragAndDrop = () => {
		const context = getContext('drag-and-drop');
		if (!context) {
			throw new Error('useDragAndDrop must be used within a DragAndDropProvider');
		}
		return context as { current: string | null };
	};
</script>

<script lang="ts">
	import { onDestroy, setContext, type Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();

	let dragType = $state(null);

	setContext('drag-and-drop', {
		set current(value) {
			dragType = value;
		},
		get current() {
			return dragType;
		}
	});

	onDestroy(() => {
		dragType = null;
	});
</script>

{@render children()}
