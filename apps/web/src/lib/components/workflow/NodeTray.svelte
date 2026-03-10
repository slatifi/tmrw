<script lang="ts">
	import Card from '../ui/card/card.svelte';
	import { useDragAndDrop } from './DragAndDrop.svelte';
	import Recommendation from './nodes/outlines/Recommendation.svelte';
	import Decision from './nodes/outlines/Decision.svelte';
	import Choice from './nodes/outlines/Choice.svelte';
	import Pause from './nodes/outlines/Pause.svelte';
	import Stop from './nodes/outlines/Stop.svelte';

	const type = useDragAndDrop();

	const onDragStart = (event: DragEvent, nodeType: string) => {
		if (!event.dataTransfer) return;

		type.current = nodeType;
		event.dataTransfer.effectAllowed = 'move';
	};
</script>

<Card class="flex items-center gap-4 p-2">
	<Recommendation
		scale={0.5}
		draggable={true}
		onDragStart={(e) => onDragStart(e, 'recommendation')}
	/>
	<Decision scale={0.5} draggable={true} onDragStart={(e) => onDragStart(e, 'decision')} />
	<Choice scale={0.5} draggable={true} onDragStart={(e) => onDragStart(e, 'choice')} />
	<Pause scale={0.6} draggable={true} onDragStart={(e) => onDragStart(e, 'pause')} />
	<Stop scale={0.6} draggable={true} onDragStart={(e) => onDragStart(e, 'stop')} />
</Card>
